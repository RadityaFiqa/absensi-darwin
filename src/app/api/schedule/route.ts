import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getSessionUser } from '@/lib/auth-server';
import { planDailyJobsForUser, getDateStringInTimezone } from '@/lib/attendance-worker';
import { isValidTimezone, resolveTimezone } from '@/lib/timezone';

// GET /api/schedule - Retrieve user's schedule configuration and today's jobs
export async function GET(request: Request) {
  try {
    const caller = await getSessionUser(request);
    if (!caller) {
      return NextResponse.json({ success: false, message: 'Sesi tidak valid' }, { status: 401 });
    }

    // 1. Get or create schedule configuration
    let schedRes = await query(
      `SELECT * FROM attendance_schedules WHERE user_id = $1`,
      [caller.id]
    );

    if (schedRes.rowCount === 0) {
      // Create default schedule for user
      await query(
        `INSERT INTO attendance_schedules (
          user_id, is_enabled, checkin_enabled, checkin_start_time, 
          checkout_enabled, checkout_start_time, working_days, timezone, 
          preferred_location_id
        ) VALUES ($1, false, true, '07:45', true, '17:00', '1,2,3,4,5', 'Asia/Makassar', $2)
        ON CONFLICT (user_id) DO NOTHING`,
        [caller.id, caller.preferred_location_id || null]
      );
      schedRes = await query('SELECT * FROM attendance_schedules WHERE user_id = $1', [caller.id]);
    }

    const schedule = schedRes.rows[0];

    // 2. Count user's enabled photos
    const photoCountRes = await query(
      `SELECT 
         count(*) as total,
         count(*) FILTER (WHERE is_enabled = true) as enabled
       FROM user_photos 
       WHERE user_id = $1`,
      [caller.id]
    );
    const totalPhotos = parseInt(photoCountRes.rows[0]?.total || '0', 10);
    const enabledPhotos = parseInt(photoCountRes.rows[0]?.enabled || '0', 10);

    // 3. Ensure today's jobs are planned if schedule is active
    if (schedule.is_enabled) {
      await planDailyJobsForUser(caller.id);
    }

    // 4. Fetch today's jobs
    const tz = resolveTimezone(schedule.timezone);
    const todayStr = getDateStringInTimezone(new Date(), tz);

    const jobsRes = await query(
      `SELECT j.*, 
              p.photo_name, p.file_type, p.photo_data,
              l.name as location_name
       FROM attendance_jobs j
       LEFT JOIN user_photos p ON p.id = j.photo_id
       LEFT JOIN locations l ON l.id = COALESCE(j.location_id, $2)
       WHERE j.user_id = $1 AND j.job_date = $3
       ORDER BY j.attendance_type ASC`,
      [caller.id, schedule.preferred_location_id, todayStr]
    );

    return NextResponse.json({
      success: true,
      schedule: {
        is_enabled: schedule.is_enabled,
        checkin_enabled: schedule.checkin_enabled,
        checkin_start_time: schedule.checkin_start_time || '07:45',
        checkout_enabled: schedule.checkout_enabled,
        checkout_start_time: schedule.checkout_start_time || '17:00',
        working_days: (schedule.working_days || '1,2,3,4,5').split(',').map(Number),
        timezone: tz,
        window_minutes: schedule.window_minutes || 10,
        preferred_location_id: schedule.preferred_location_id,
      },
      stats: {
        total_photos: totalPhotos,
        enabled_photos: enabledPhotos,
      },
      today_jobs: jobsRes.rows,
    });
  } catch (error: any) {
    console.error('GET /api/schedule Error:', error.message);
    return NextResponse.json({ success: false, message: error.message || 'Gagal memuat jadwal' }, { status: 500 });
  }
}

// POST /api/schedule - Update schedule configuration
export async function POST(request: Request) {
  try {
    const caller = await getSessionUser(request);
    if (!caller) {
      return NextResponse.json({ success: false, message: 'Sesi tidak valid' }, { status: 401 });
    }

    const body = await request.json();
    const {
      is_enabled,
      checkin_enabled,
      checkin_start_time,
      checkout_enabled,
      checkout_start_time,
      working_days,
      timezone,
      preferred_location_id,
    } = body;

    const fields: string[] = [];
    const params: any[] = [];
    let paramIndex = 1;

    if (is_enabled !== undefined) {
      fields.push(`is_enabled = $${paramIndex++}`);
      params.push(Boolean(is_enabled));
    }
    if (checkin_enabled !== undefined) {
      fields.push(`checkin_enabled = $${paramIndex++}`);
      params.push(Boolean(checkin_enabled));
    }
    if (checkin_start_time !== undefined) {
      fields.push(`checkin_start_time = $${paramIndex++}`);
      params.push(checkin_start_time);
    }
    if (checkout_enabled !== undefined) {
      fields.push(`checkout_enabled = $${paramIndex++}`);
      params.push(Boolean(checkout_enabled));
    }
    if (checkout_start_time !== undefined) {
      fields.push(`checkout_start_time = $${paramIndex++}`);
      params.push(checkout_start_time);
    }
    if (working_days !== undefined) {
      const daysStr = Array.isArray(working_days) ? working_days.join(',') : String(working_days);
      fields.push(`working_days = $${paramIndex++}`);
      params.push(daysStr);
    }
    if (timezone !== undefined) {
      if (!isValidTimezone(timezone)) {
        return NextResponse.json({ success: false, message: `Zona waktu tidak valid: ${timezone}` }, { status: 400 });
      }
      fields.push(`timezone = $${paramIndex++}`);
      params.push(timezone);
    }
    if (preferred_location_id !== undefined) {
      fields.push(`preferred_location_id = $${paramIndex++}`);
      params.push(
        preferred_location_id === null || preferred_location_id === ''
          ? null
          : parseInt(preferred_location_id, 10)
      );
    }

    if (fields.length === 0) {
      return NextResponse.json({ success: false, message: 'Tidak ada data untuk diperbarui' }, { status: 400 });
    }

    fields.push('updated_at = CURRENT_TIMESTAMP');
    params.push(caller.id);

    // Update attendance_schedules
    await query(
      `UPDATE attendance_schedules 
       SET ${fields.join(', ')} 
       WHERE user_id = $${paramIndex}`,
      params
    );

    // Sync legacy columns in users table
    const userUpdateFields: string[] = [];
    const userParams: any[] = [];
    let userParamIndex = 1;

    if (is_enabled !== undefined) {
      userUpdateFields.push(`auto_attendance = $${userParamIndex++}`);
      userParams.push(Boolean(is_enabled));
    }
    if (checkin_start_time !== undefined) {
      userUpdateFields.push(`cutoff_clockin = $${userParamIndex++}`);
      userParams.push(checkin_start_time);
    }
    if (checkout_start_time !== undefined) {
      userUpdateFields.push(`cutoff_checkout = $${userParamIndex++}`);
      userParams.push(checkout_start_time);
    }
    if (preferred_location_id !== undefined) {
      userUpdateFields.push(`preferred_location_id = $${userParamIndex++}`);
      userParams.push(
        preferred_location_id === null || preferred_location_id === ''
          ? null
          : parseInt(preferred_location_id, 10)
      );
    }

    if (userUpdateFields.length > 0) {
      userParams.push(caller.id);
      await query(
        `UPDATE users 
         SET ${userUpdateFields.join(', ')}, updated_at = CURRENT_TIMESTAMP 
         WHERE id = $${userParamIndex}`,
        userParams
      );
    }

    // Re-plan today's jobs from the new config (also clears not-yet-run jobs
    // when the schedule or check-in/check-out is turned off)
    await planDailyJobsForUser(caller.id);

    // Fetch updated schedule & jobs
    const updatedRes = await query('SELECT * FROM attendance_schedules WHERE user_id = $1', [caller.id]);
    const updatedSchedule = updatedRes.rows[0];

    const tz = resolveTimezone(updatedSchedule.timezone);
    const todayStr = getDateStringInTimezone(new Date(), tz);

    const jobsRes = await query(
      `SELECT j.*, 
              p.photo_name, p.file_type, p.photo_data,
              l.name as location_name
       FROM attendance_jobs j
       LEFT JOIN user_photos p ON p.id = j.photo_id
       LEFT JOIN locations l ON l.id = COALESCE(j.location_id, $2)
       WHERE j.user_id = $1 AND j.job_date = $3
       ORDER BY j.attendance_type ASC`,
      [caller.id, updatedSchedule.preferred_location_id, todayStr]
    );

    return NextResponse.json({
      success: true,
      message: 'Jadwal absensi berhasil disimpan',
      schedule: {
        is_enabled: updatedSchedule.is_enabled,
        checkin_enabled: updatedSchedule.checkin_enabled,
        checkin_start_time: updatedSchedule.checkin_start_time,
        checkout_enabled: updatedSchedule.checkout_enabled,
        checkout_start_time: updatedSchedule.checkout_start_time,
        working_days: (updatedSchedule.working_days || '1,2,3,4,5').split(',').map(Number),
        timezone: tz,
        window_minutes: updatedSchedule.window_minutes,
        preferred_location_id: updatedSchedule.preferred_location_id,
      },
      today_jobs: jobsRes.rows,
    });
  } catch (error: any) {
    console.error('POST /api/schedule Error:', error.message);
    return NextResponse.json({ success: false, message: error.message || 'Gagal menyimpan jadwal' }, { status: 500 });
  }
}
