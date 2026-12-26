import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getSessionUser } from '@/lib/auth-server';
import {
  addMinutesToTimeString,
  describeTimezone,
  getMinutesOfDayInTimezone,
  getRuntimeTimezone,
  parseDateTimeInTimezone,
  resolveTimezone,
} from '@/lib/timezone';

/**
 * GET /api/debug/time
 * Shows the same instant as seen by the server process, the database session
 * and the user's attendance schedule timezone (the one the worker uses).
 * The device's own timezone is added by the browser.
 */
export async function GET(request: Request) {
  try {
    const caller = await getSessionUser(request);
    const now = new Date();
    const serverTz = getRuntimeTimezone();

    const dbRes = await query(
      `SELECT now() AS db_now, current_setting('TimeZone') AS db_timezone, CURRENT_DATE::text AS db_current_date`
    );
    const db = dbRes.rows[0];

    let schedule = null;
    if (caller) {
      const schedRes = await query(
        `SELECT is_enabled, timezone, working_days, window_minutes,
                checkin_enabled, checkin_start_time, checkout_enabled, checkout_start_time
         FROM attendance_schedules WHERE user_id = $1`,
        [caller.id]
      );
      if (schedRes.rowCount > 0) {
        const s = schedRes.rows[0];
        const tz = resolveTimezone(s.timezone);
        const info = describeTimezone(tz, now);
        const windowMinutes = s.window_minutes || 10;
        const workingDays = String(s.working_days || '1,2,3,4,5')
          .split(',')
          .map((d: string) => parseInt(d.trim(), 10));
        const window = (enabled: boolean, start: string) => {
          const startAt = parseDateTimeInTimezone(info.date, start, tz);
          return {
            enabled: enabled !== false,
            local: `${start} – ${addMinutesToTimeString(start, windowMinutes)} ${info.abbr}`,
            start_utc: startAt.toISOString(),
            end_utc: new Date(startAt.getTime() + windowMinutes * 60000).toISOString(),
          };
        };

        schedule = {
          ...info,
          stored_timezone: s.timezone,
          minutes_of_day: getMinutesOfDayInTimezone(now, tz),
          is_enabled: s.is_enabled,
          working_days: workingDays,
          is_working_day: workingDays.includes(info.weekday),
          window_minutes: windowMinutes,
          checkin_window: window(s.checkin_enabled, s.checkin_start_time || '07:45'),
          checkout_window: window(s.checkout_enabled, s.checkout_start_time || '17:00'),
        };
      }
    }

    return NextResponse.json({
      success: true,
      debug_info: {
        utc_now: now.toISOString(),
        server: describeTimezone(serverTz, now),
        database: {
          session_timezone: db.db_timezone,
          now_utc: new Date(db.db_now).toISOString(),
          current_date: db.db_current_date,
          clock_skew_ms: new Date(db.db_now).getTime() - now.getTime(),
        },
        schedule,
        user_authenticated: !!caller,
      },
    });
  } catch (error: any) {
    console.error('Debug Time API error:', error.message);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
