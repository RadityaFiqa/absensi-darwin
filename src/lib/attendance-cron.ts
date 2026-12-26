import cron, { type ScheduledTask } from 'node-cron';
import { planDailyJobsForAllActiveUsers, executeDueAttendanceJobs } from './attendance-worker';

export async function runAutoAttendanceCron() {
  const timestamp = new Date().toISOString();
  console.log(`[CRON] Running scheduled attendance check at: ${timestamp}`);
  try {
    // 1. Ensure daily jobs are planned/generated for today for all active schedule users
    const planned = await planDailyJobsForAllActiveUsers();
    if (planned > 0) {
      console.log(`[CRON] Successfully planned/verified ${planned} daily attendance job(s).`);
    }

    // 2. Execute any pending jobs that have reached their scheduled time within the 10-minute window
    const { executed, missed } = await executeDueAttendanceJobs();
    if (executed > 0 || missed > 0) {
      console.log(`[CRON] Execution cycle finished: ${executed} job(s) processed, ${missed} expired job(s) marked missed.`);
    }
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error('[CRON] Error during cron execution cycle:', errMsg);
  }
}

declare global {
  var attendanceCronTask: ScheduledTask | undefined;
}

export function startAttendanceCron() {
  if (global.attendanceCronTask) {
    // Replace the task left by a previous module instance (dev hot reload),
    // otherwise it keeps running stale worker/client code.
    global.attendanceCronTask.stop();
    global.attendanceCronTask = undefined;
    console.log('[CRON] Replacing existing node-cron task with the current code.');
  }

  // Run immediately on server boot
  runAutoAttendanceCron();

  // Schedule to run every 1 minute so that randomized times within the 10-minute window execute accurately
  global.attendanceCronTask = cron.schedule('* * * * *', () => {
    runAutoAttendanceCron();
  }, {
    timezone: 'Asia/Makassar',
  });

  console.log('[CRON] 1-minute attendance worker scheduled (each user is evaluated in their own schedule timezone).');
}
