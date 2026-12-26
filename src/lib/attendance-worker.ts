import { query } from './db';
import { logActivity } from './logger';
import { darwinboxClient } from './darwinbox/client';
import { hasCheckedInToday, hasCheckedOutToday } from './darwinbox/types';
import {
  getDateStringInTimezone,
  getDayOfWeekInTimezone,
  parseDateTimeInTimezone,
  resolveTimezone,
  getTimezoneAbbr,
  formatTimeInTimezone,
} from './timezone';

export interface PlanJobResult {
  jobId?: number;
  attendanceType: 'CHECK_IN' | 'CHECK_OUT';
  scheduledTime?: string;
  windowStart: string;
  windowEnd: string;
  photoId?: number | null;
  status: string;
  reason?: string;
}

// Timezone helpers live in ./timezone (shared with the browser); re-exported
// here because API routes import them from the worker.
export { getDateStringInTimezone, getDayOfWeekInTimezone, parseDateTimeInTimezone } from './timezone';

/**
 * Plan / Generate attendance jobs for a specific user for a given date
 * Respects:
 * - Working days
 * - Configured 10-minute window (start_time to start_time + 10 mins)
 * - Randomized execution time within the window
 * - Random enabled photo selection
 * - Safe persistence (UNIQUE constraint across restarts)
 */
/** Job statuses that have not touched Darwinbox yet and may be re-planned. */
const UNSTARTED_STATUSES = ['PENDING', 'SKIPPED', 'MISSED'];

/**
 * Delete today's jobs that have not started yet, so they can be re-planned from
 * the current schedule. RUNNING / SUCCESS / FAILED jobs are never touched.
 */
async function deleteUnstartedJobs(userId: number, dateStr: string, attendanceType?: 'CHECK_IN' | 'CHECK_OUT') {
  const res = await query(
    `DELETE FROM attendance_jobs
     WHERE user_id = $1 AND job_date = $2 AND status = ANY($3::text[])
       ${attendanceType ? 'AND attendance_type = $4' : ''}`,
    attendanceType ? [userId, dateStr, UNSTARTED_STATUSES, attendanceType] : [userId, dateStr, UNSTARTED_STATUSES]
  );
  return res.rowCount || 0;
}

export async function planDailyJobsForUser(
  userId: number,
  targetDate?: Date
): Promise<PlanJobResult[]> {
  const results: PlanJobResult[] = [];

  // Fetch user schedule and user info
  const schedRes = await query(
    `SELECT s.*, u.employee_no, u.token, u.udid 
     FROM attendance_schedules s
     JOIN users u ON u.id = s.user_id
     WHERE s.user_id = $1 AND u.is_active = true`,
    [userId]
  );

  if (schedRes.rowCount === 0) {
    return results;
  }

  const schedule = schedRes.rows[0];
  const tz = resolveTimezone(schedule.timezone);
  const now = targetDate || new Date();
  const dateStr = getDateStringInTimezone(now, tz);
  const dayOfWeek = getDayOfWeekInTimezone(now, tz);

  if (!schedule.is_enabled) {
    // Schedule turned off: drop today's jobs that would otherwise still run
    await deleteUnstartedJobs(userId, dateStr);
    return results;
  }

  // Check working days eligibility
  const workingDays = (schedule.working_days || '1,2,3,4,5')
    .split(',')
    .map((s: string) => parseInt(s.trim(), 10));

  if (!workingDays.includes(dayOfWeek)) {
    console.log(`[WORKER] User ${schedule.employee_no} is scheduled off today (day ${dayOfWeek} not in working days: ${schedule.working_days})`);
    await deleteUnstartedJobs(userId, dateStr);
    return results;
  }

  const windowMinutes = schedule.window_minutes || 10;

  // Types to evaluate: CHECK_IN and CHECK_OUT
  const typesToPlan: Array<{
    type: 'CHECK_IN' | 'CHECK_OUT';
    enabled: boolean;
    startTime: string;
  }> = [
    {
      type: 'CHECK_IN',
      enabled: schedule.checkin_enabled !== false,
      startTime: schedule.checkin_start_time || '07:45',
    },
    {
      type: 'CHECK_OUT',
      enabled: schedule.checkout_enabled !== false,
      startTime: schedule.checkout_start_time || '17:00',
    },
  ];

  // Fetch enabled photos for this user
  const photoRes = await query(
    `SELECT id, photo_name 
     FROM user_photos 
     WHERE user_id = $1 AND is_enabled = true 
     ORDER BY id ASC`,
    [userId]
  );

  const enabledPhotos = photoRes.rows;

  for (const item of typesToPlan) {
    if (!item.enabled) {
      await deleteUnstartedJobs(userId, dateStr, item.type);
      continue;
    }

    // Window from the CURRENT schedule configuration
    const windowStart = parseDateTimeInTimezone(dateStr, item.startTime, tz);
    const windowEnd = new Date(windowStart.getTime() + windowMinutes * 60 * 1000);

    // Check if a job already exists for this user, date, and attendance type
    const existingJobRes = await query(
      `SELECT id, status, scheduled_time, window_start_time, window_end_time, photo_id, last_error 
       FROM attendance_jobs 
       WHERE user_id = $1 AND job_date = $2 AND attendance_type = $3`,
      [userId, dateStr, item.type]
    );

    if (existingJobRes.rowCount > 0) {
      const job = existingJobRes.rows[0];

      // A job that has not run yet is stale when the schedule (window) changed,
      // when it was skipped for lack of photos and photos now exist, or when its
      // photo has since been disabled. Re-plan it from the current config.
      const isUnstarted = UNSTARTED_STATUSES.includes(job.status);
      const windowChanged =
        new Date(job.window_start_time).getTime() !== windowStart.getTime() ||
        new Date(job.window_end_time).getTime() !== windowEnd.getTime();
      // Only jobs skipped for lack of photos; "Already checked in/out" skips stay final
      const photosNowAvailable =
        job.status === 'SKIPPED' && String(job.last_error || '').includes('No enabled photos') && enabledPhotos.length > 0;
      const photoDisabled =
        job.status === 'PENDING' && job.photo_id != null && !enabledPhotos.some((p: { id: number }) => p.id === job.photo_id);
      const needsReplan = isUnstarted && (windowChanged || photosNowAvailable || photoDisabled);

      if (!needsReplan) {
        // Up to date, or already executed: keep scheduled time and photo as-is
        results.push({
          jobId: job.id,
          attendanceType: item.type,
          scheduledTime: job.scheduled_time.toISOString(),
          windowStart: job.window_start_time.toISOString(),
          windowEnd: job.window_end_time.toISOString(),
          photoId: job.photo_id,
          status: job.status,
          reason: 'Persisted job retained across restarts',
        });
        continue;
      }

      // Guarded by status so a job the executor just picked up is never removed
      // (if it was, the INSERT below is a no-op thanks to ON CONFLICT).
      await query(`DELETE FROM attendance_jobs WHERE id = $1 AND status = ANY($2::text[])`, [job.id, UNSTARTED_STATUSES]);
      console.log(`[WORKER] Re-planning ${item.type} job #${job.id} for ${schedule.employee_no} from the updated schedule`);
    }

    // If current time is ALREADY past the 10-minute window, mark as MISSED
    if (now.getTime() > windowEnd.getTime()) {
      const missedRes = await query(
        `INSERT INTO attendance_jobs (
          user_id, attendance_type, job_date, window_start_time, window_end_time, 
          scheduled_time, status, last_error
        ) VALUES ($1, $2, $3, $4, $5, $6, 'MISSED', $7)
        ON CONFLICT (user_id, job_date, attendance_type) DO NOTHING
        RETURNING id`,
        [
          userId,
          item.type,
          dateStr,
          windowStart,
          windowEnd,
          windowStart,
          'Missed: Configured 10-minute execution window already ended before job creation',
        ]
      );

      results.push({
        jobId: missedRes.rows[0]?.id,
        attendanceType: item.type,
        windowStart: windowStart.toISOString(),
        windowEnd: windowEnd.toISOString(),
        status: 'MISSED',
        reason: 'Window already ended for today',
      });
      continue;
    }

    // Check if at least one enabled photo exists
    if (enabledPhotos.length === 0) {
      console.warn(`[WORKER] User ${schedule.employee_no} has no enabled photos in gallery. Skipping job ${item.type}.`);
      const skipRes = await query(
        `INSERT INTO attendance_jobs (
          user_id, attendance_type, job_date, window_start_time, window_end_time, 
          scheduled_time, status, last_error
        ) VALUES ($1, $2, $3, $4, $5, $6, 'SKIPPED', $7)
        ON CONFLICT (user_id, job_date, attendance_type) DO NOTHING
        RETURNING id`,
        [
          userId,
          item.type,
          dateStr,
          windowStart,
          windowEnd,
          windowStart,
          'Skipped: No enabled photos available in gallery',
        ]
      );

      results.push({
        jobId: skipRes.rows[0]?.id,
        attendanceType: item.type,
        windowStart: windowStart.toISOString(),
        windowEnd: windowEnd.toISOString(),
        status: 'SKIPPED',
        reason: 'No enabled photos in gallery',
      });
      continue;
    }

    // Randomly select one photo from enabled photos
    const randomIndex = Math.floor(Math.random() * enabledPhotos.length);
    const selectedPhoto = enabledPhotos[randomIndex];

    // Pick a random execution time within the 10-minute window (0 to windowMinutes * 60 seconds)
    const totalWindowSeconds = windowMinutes * 60;
    const randomOffsetSeconds = Math.floor(Math.random() * (totalWindowSeconds + 1));
    const scheduledTime = new Date(windowStart.getTime() + randomOffsetSeconds * 1000);

    // Persist scheduled job
    const insertRes = await query(
      `INSERT INTO attendance_jobs (
        user_id, attendance_type, job_date, window_start_time, window_end_time, 
        scheduled_time, photo_id, location_id, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'PENDING')
      ON CONFLICT (user_id, job_date, attendance_type) DO NOTHING
      RETURNING id, scheduled_time`,
      [
        userId,
        item.type,
        dateStr,
        windowStart,
        windowEnd,
        scheduledTime,
        selectedPhoto.id,
        schedule.preferred_location_id,
      ]
    );

    if (insertRes.rowCount > 0) {
      console.log(
        `[WORKER] Created job ${item.type} for ${schedule.employee_no} at ${formatTimeInTimezone(scheduledTime, tz)} ${getTimezoneAbbr(tz)} (${scheduledTime.toISOString()}) using photo ${selectedPhoto.id} (${selectedPhoto.photo_name})`
      );
      results.push({
        jobId: insertRes.rows[0].id,
        attendanceType: item.type,
        scheduledTime: scheduledTime.toISOString(),
        windowStart: windowStart.toISOString(),
        windowEnd: windowEnd.toISOString(),
        photoId: selectedPhoto.id,
        status: 'PENDING',
      });
    }
  }

  return results;
}

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

/**
 * Plan daily jobs for all active users with enabled schedule
 */
export async function planDailyJobsForAllActiveUsers(): Promise<number> {
  const usersRes = await query(
    `SELECT s.user_id 
     FROM attendance_schedules s
     JOIN users u ON u.id = s.user_id
     WHERE s.is_enabled = true AND u.is_active = true`
  );

  let plannedCount = 0;
  for (const row of usersRes.rows) {
    try {
      const res = await planDailyJobsForUser(row.user_id);
      plannedCount += res.length;
    } catch (err: unknown) {
      console.error(`[WORKER] Failed planning jobs for user ID ${row.user_id}:`, getErrorMessage(err));
    }
  }
  return plannedCount;
}

/**
 * Main execution step:
 * 1. Mark expired pending jobs as MISSED if past window_end_time
 * 2. Find eligible due jobs (PENDING, scheduled_time <= NOW, window_end_time >= NOW)
 * 3. Atomically acquire RUNNING lock
 * 4. Recheck eligibility with upstream status
 * 5. Verify face photo with persisted photo
 * 6. Submit attendance
 * 7. Reconcile on timeout
 * 8. Safe retry transient failures within window
 */
export async function executeDueAttendanceJobs(): Promise<{ executed: number; missed: number }> {
  let executedCount = 0;
  let missedCount = 0;

  try {
    // 1. Mark expired pending jobs as MISSED
    const expiredRes = await query(
      `UPDATE attendance_jobs 
       SET status = 'MISSED', 
           last_error = 'Missed: Current time is past the configured 10-minute window', 
           updated_at = CURRENT_TIMESTAMP 
       WHERE status = 'PENDING' AND window_end_time < CURRENT_TIMESTAMP 
       RETURNING id`
    );
    missedCount = expiredRes.rowCount;
    if (missedCount > 0) {
      console.log(`[WORKER] Marked ${missedCount} expired job(s) as MISSED.`);
    }

    // 2. Query due jobs
    const dueJobsRes = await query(
      `SELECT j.*, u.employee_no, u.token, u.udid, s.timezone, s.preferred_location_id,
              p.photo_data, p.photo_name,
              l.id as loc_id, l.name as loc_name, l.latitude as loc_latitude, l.longitude as loc_longitude
       FROM attendance_jobs j
       JOIN users u ON u.id = j.user_id
       JOIN attendance_schedules s ON s.user_id = j.user_id
       LEFT JOIN user_photos p ON p.id = j.photo_id
       LEFT JOIN locations l ON l.id = COALESCE(j.location_id, s.preferred_location_id, u.preferred_location_id)
       WHERE j.status = 'PENDING'
         AND j.scheduled_time <= CURRENT_TIMESTAMP
         AND j.window_end_time >= CURRENT_TIMESTAMP
       ORDER BY j.scheduled_time ASC
       LIMIT 10`
    );

    for (const job of dueJobsRes.rows) {
      // 3. Atomically acquire concurrency lock
      const lockRes = await query(
        `UPDATE attendance_jobs 
         SET status = 'RUNNING', attempts = attempts + 1, updated_at = CURRENT_TIMESTAMP 
         WHERE id = $1 AND status = 'PENDING' 
         RETURNING id`,
        [job.id]
      );

      if (lockRes.rowCount === 0) {
        // Another worker thread acquired this job
        continue;
      }

      executedCount++;
      const actionTypeVal = job.attendance_type === 'CHECK_OUT' ? 2 : 1;
      const actionLabel = actionTypeVal === 1 ? 'CLOCK_IN' : 'CLOCK_OUT';

      console.log(`[WORKER] Executing job #${job.id} (${actionLabel}) for user ${job.employee_no}...`);

      try {
        if (!job.token) {
          throw new Error('User has no authentication token configured');
        }

        if (!job.photo_data) {
          throw new Error('No photo associated with this job or photo was deleted');
        }

        // Resolve location
        let targetLoc = null;
        if (job.loc_name && job.loc_latitude && job.loc_longitude) {
          targetLoc = {
            name: job.loc_name,
            latitude: job.loc_latitude,
            longitude: job.loc_longitude,
          };
        } else {
          const locRes = await query('SELECT name, latitude, longitude FROM locations WHERE is_active = true LIMIT 1');
          if (locRes.rowCount === 0) {
            throw new Error('Tidak ada lokasi aktif yang tersedia di sistem');
          }
          targetLoc = locRes.rows[0];
        }

        const latlng = `${targetLoc.latitude},${targetLoc.longitude}`;
        const locationBase64 = Buffer.from(targetLoc.name).toString('base64');

        // 4. Recheck eligibility with upstream dashboard
        console.log(`[WORKER] Rechecking attendance status for ${job.employee_no}...`);
        const dashRes = await darwinboxClient.getDashboardStatus(job.token);

        if (dashRes.status === 1 && dashRes.message) {
          const todayData = dashRes.message;
          const hasCheckedIn = hasCheckedInToday(todayData);
          const hasCheckedOut = hasCheckedOutToday(todayData);
          console.log(
            `[WORKER] Darwinbox status for ${job.employee_no}: last_action=${todayData.last_action}, button_stage=${todayData.button_stage}, ` +
            `check_in_time=${JSON.stringify(todayData.check_in_time)}, first_check_in_time=${JSON.stringify(todayData.first_check_in_time)}, ` +
            `check_out_time=${JSON.stringify(todayData.check_out_time)}`
          );

          if (actionTypeVal === 1 && hasCheckedIn) {
            console.log(`[WORKER] Employee ${job.employee_no} already checked in. Skipping job.`);
            await query(
              `UPDATE attendance_jobs 
               SET status = 'SKIPPED', last_error = 'Already checked in for today', updated_at = CURRENT_TIMESTAMP 
               WHERE id = $1`,
              [job.id]
            );
            continue;
          }

          if (actionTypeVal === 2 && hasCheckedOut) {
            console.log(`[WORKER] Employee ${job.employee_no} already checked out. Skipping job.`);
            await query(
              `UPDATE attendance_jobs 
               SET status = 'SKIPPED', last_error = 'Already checked out for today', updated_at = CURRENT_TIMESTAMP 
               WHERE id = $1`,
              [job.id]
            );
            continue;
          }
        }

        // 5. Execute face verification
        console.log(`[WORKER] Verifying face for job #${job.id}...`);
        const faceRes = await darwinboxClient.verifyFace(job.token, job.photo_data);

        if (!faceRes || faceRes.status !== 1 || !faceRes.verification_id) {
          const faceErrMsg = faceRes?.message || 'Face verification failed';
          throw new Error(faceErrMsg);
        }

        // 6. Submit check-in / check-out
        console.log(`[WORKER] Submitting punch to Darwinbox for job #${job.id}...`);
        let checkInRes = null;
        let isTimeout = false;

        try {
          checkInRes = await darwinboxClient.submitCheckIn({
            latlng,
            verification_id: faceRes.verification_id,
            in_out: actionTypeVal,
            location_type: '1',
            location: locationBase64,
            message: 'Auto attendance generated by scheduled worker',
            udid: job.udid || '',
            token: job.token,
            checkin_id: dashRes.message?.id,
          });
        } catch (submitErr: unknown) {
          const errObj = submitErr as { code?: string; message?: string };
          if (errObj?.code === 'ECONNABORTED' || errObj?.message?.includes('timeout')) {
            isTimeout = true;
            console.warn(`[WORKER] Submission timed out for job #${job.id}. Initiating reconciliation...`);
          } else {
            throw submitErr;
          }
        }

        // 7. Handle ambiguous timeout reconciliation
        if (isTimeout) {
          const reconcile = await darwinboxClient.reconcileAttendanceStatus(job.token, actionTypeVal);
          if (reconcile.isRecorded) {
            console.log(`[WORKER] Job #${job.id} reconciled: Punch confirmed recorded upstream!`);
            checkInRes = {
              status: 1,
              message: `Pukulan presensi terkonfirmasi masuk via rekonsiliasi (${reconcile.message})`,
            };
          } else {
            // Not recorded upstream. Check if we can retry within window
            const nowTime = new Date().getTime();
            const windowEndTime = new Date(job.window_end_time).getTime();
            if (nowTime < windowEndTime && job.attempts < job.max_attempts) {
              console.log(`[WORKER] Reconciled unsubmitted: Queuing job #${job.id} for retry.`);
              await query(
                `UPDATE attendance_jobs 
                 SET status = 'PENDING', 
                     last_error = 'Submission timed out, reconciled unsubmitted; queued for retry', 
                     updated_at = CURRENT_TIMESTAMP 
                 WHERE id = $1`,
                [job.id]
              );
              continue;
            } else {
              throw new Error('Submission timed out and 10-minute window expired or max retries reached');
            }
          }
        }

        // Handle submission result
        if (checkInRes && checkInRes.status === 1) {
          // Success!
          await query(
            `UPDATE attendance_jobs 
             SET status = 'SUCCESS', 
                 executed_at = CURRENT_TIMESTAMP, 
                 last_error = NULL, 
                 result_details = $2, 
                 updated_at = CURRENT_TIMESTAMP 
             WHERE id = $1`,
            [job.id, JSON.stringify(checkInRes)]
          );

          console.log(`[WORKER] Successfully completed ${actionLabel} for job #${job.id}!`);

          // Safe logging (no passwords, tokens, or photos)
          const logAction = actionTypeVal === 1 ? 'CLOCK_IN_AUTO' : 'CLOCK_OUT_AUTO';
          await logActivity(
            job.employee_no,
            logAction,
            `Scheduled Auto ${actionTypeVal === 1 ? 'Clock In' : 'Clock Out'} sukses di: ${targetLoc.name}`,
            '127.0.0.1',
            'Scheduled Worker'
          );
        } else {
          throw new Error(checkInRes?.message || 'Posting attendance to provider failed');
        }
      } catch (err: unknown) {
        const errMsg = getErrorMessage(err);
        console.error(`[WORKER] Job #${job.id} encountered error:`, errMsg);

        const nowTime = new Date().getTime();
        const windowEndTime = new Date(job.window_end_time).getTime();
        const canRetry = nowTime < windowEndTime && job.attempts < job.max_attempts;

        // Non-transient errors like invalid photo shouldn't be retried blindly
        const isNonTransient = errMsg.includes('Wajah tidak') || 
                               errMsg.includes('Face verification failed') || 
                               errMsg.includes('Format file') ||
                               errMsg.includes('already');

        if (canRetry && !isNonTransient) {
          console.log(`[WORKER] Job #${job.id} is transiently failed and within window. Setting back to PENDING for retry.`);
          await query(
            `UPDATE attendance_jobs 
             SET status = 'PENDING', last_error = $2, updated_at = CURRENT_TIMESTAMP 
             WHERE id = $1`,
            [job.id, `Retry pending: ${errMsg}`]
          );
        } else {
          await query(
            `UPDATE attendance_jobs 
             SET status = 'FAILED', last_error = $2, updated_at = CURRENT_TIMESTAMP 
             WHERE id = $1`,
            [job.id, errMsg]
          );

          // Log failure
          const failAction = actionTypeVal === 1 ? 'AUTO_CLOCK_IN_FAILED' : 'AUTO_CLOCK_OUT_FAILED';
          await logActivity(
            job.employee_no,
            failAction,
            `Auto ${actionLabel} gagal: ${errMsg}`,
            '127.0.0.1',
            'Scheduled Worker'
          );
        }
      }
    }
  } catch (loopErr: unknown) {
    console.error('[WORKER] Error in executeDueAttendanceJobs:', getErrorMessage(loopErr));
  }

  return { executed: executedCount, missed: missedCount };
}
