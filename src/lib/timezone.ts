/**
 * Timezone helpers shared by server and browser.
 *
 * The attendance schedule's timezone (attendance_schedules.timezone) is the
 * single source of truth for "local time". Never rely on the server's or the
 * device's own timezone: the server may run in UTC and the user may open the
 * app from a phone or laptop set to a different zone.
 */

export interface IndonesiaTimezone {
  id: string;
  abbr: 'WIB' | 'WITA' | 'WIT';
  gmt: string;
  label: string;
}

export const INDONESIA_TIMEZONES: IndonesiaTimezone[] = [
  { id: 'Asia/Jakarta', abbr: 'WIB', gmt: 'GMT+7', label: 'WIB - Asia/Jakarta (GMT+7)' },
  { id: 'Asia/Makassar', abbr: 'WITA', gmt: 'GMT+8', label: 'WITA - Asia/Makassar (GMT+8)' },
  { id: 'Asia/Jayapura', abbr: 'WIT', gmt: 'GMT+9', label: 'WIT - Asia/Jayapura (GMT+9)' },
];

export const DEFAULT_TIMEZONE = 'Asia/Makassar';

/** Indonesian zones that share an offset with the named ones. */
const ABBR_ALIASES: Record<string, string> = {
  'Asia/Pontianak': 'WIB',
  'Asia/Ujung_Pandang': 'WITA',
};

export function isValidTimezone(tz: unknown): tz is string {
  if (typeof tz !== 'string' || !tz) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Resolve a stored timezone, falling back to the default when empty/invalid. */
export function resolveTimezone(tz?: string | null): string {
  return isValidTimezone(tz) ? tz : DEFAULT_TIMEZONE;
}

/** The timezone this runtime (server process or browser/device) is set to. */
export function getRuntimeTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export interface ZonedParts {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number; // 0-23
  minute: number;
  second: number;
  /** 0 = Sunday, 1 = Monday ... 6 = Saturday (same as working_days and Date.getDay) */
  weekday: number;
}

const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** Wall-clock parts of `date` as seen in `timezone`. */
export function getZonedParts(date: Date, timezone: string): ZonedParts {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: resolveTimezone(timezone),
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    weekday: 'short',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '0';
  return {
    year: parseInt(get('year'), 10),
    month: parseInt(get('month'), 10),
    day: parseInt(get('day'), 10),
    hour: parseInt(get('hour'), 10) % 24,
    minute: parseInt(get('minute'), 10),
    second: parseInt(get('second'), 10),
    weekday: WEEKDAYS[get('weekday')] ?? date.getUTCDay(),
  };
}

/** UTC offset of `timezone` at `date`, in minutes (WIB = +420, WITA = +480). */
export function getTimezoneOffsetMinutes(timezone: string, date: Date = new Date()): number {
  const p = getZonedParts(date, timezone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

/** "GMT+8", "GMT+5:30", "GMT-3" */
export function formatGmtOffset(offsetMinutes: number): string {
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `GMT${sign}${h}${m ? `:${String(m).padStart(2, '0')}` : ''}`;
}

/** Short label: WIB / WITA / WIT for Indonesian zones, otherwise "GMT+x". */
export function getTimezoneAbbr(timezone: string, date: Date = new Date()): string {
  const tz = resolveTimezone(timezone);
  const known = INDONESIA_TIMEZONES.find((t) => t.id === tz);
  if (known) return known.abbr;
  if (ABBR_ALIASES[tz]) return ABBR_ALIASES[tz];
  return formatGmtOffset(getTimezoneOffsetMinutes(tz, date));
}

const pad = (n: number) => String(n).padStart(2, '0');

/** "YYYY-MM-DD" of `date` in `timezone`. */
export function getDateStringInTimezone(date: Date, timezone: string = DEFAULT_TIMEZONE): string {
  const p = getZonedParts(date, timezone);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** Weekday (0 = Sunday ... 6 = Saturday) of `date` in `timezone`. */
export function getDayOfWeekInTimezone(date: Date, timezone: string = DEFAULT_TIMEZONE): number {
  return getZonedParts(date, timezone).weekday;
}

/** Minutes since local midnight of `date` in `timezone`. */
export function getMinutesOfDayInTimezone(date: Date, timezone: string = DEFAULT_TIMEZONE): number {
  const p = getZonedParts(date, timezone);
  return p.hour * 60 + p.minute;
}

/**
 * The instant at which the wall clock in `timezone` shows `dateStr` `timeStr`
 * ("YYYY-MM-DD", "HH:mm"). Independent of the server's own timezone.
 */
export function parseDateTimeInTimezone(dateStr: string, timeStr: string, timezone: string = DEFAULT_TIMEZONE): Date {
  const [year, month, day] = dateStr.split('-').map((s) => parseInt(s, 10));
  const [hour, minute] = timeStr.split(':').map((s) => parseInt(s, 10));
  const wallAsUtc = Date.UTC(year, month - 1, day, hour || 0, minute || 0, 0);
  // Two passes handle zones whose offset differs at the target instant (DST)
  let offset = getTimezoneOffsetMinutes(timezone, new Date(wallAsUtc));
  let result = wallAsUtc - offset * 60000;
  offset = getTimezoneOffsetMinutes(timezone, new Date(result));
  result = wallAsUtc - offset * 60000;
  return new Date(result);
}

/** "HH:mm" + minutes, wrapping past midnight ("23:55" + 10 -> "00:05"). */
export function addMinutesToTimeString(timeStr: string, minutes: number): string {
  const [h, m] = timeStr.split(':').map((s) => parseInt(s, 10));
  const total = (((h * 60 + m + minutes) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}

/** "HH:mm:ss" (24h) of `date` in `timezone`. */
export function formatTimeInTimezone(date: Date, timezone: string, withSeconds = true): string {
  const p = getZonedParts(date, timezone);
  return withSeconds ? `${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}` : `${pad(p.hour)}:${pad(p.minute)}`;
}

/** "Sabtu, 26 Desember 2026" in `timezone`. */
export function formatIndonesianDateInTimezone(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: resolveTimezone(timezone),
  }).format(date);
}

/** Describe `timezone` at `date` for debug output. */
export function describeTimezone(timezone: string, date: Date = new Date()) {
  const tz = resolveTimezone(timezone);
  const offset = getTimezoneOffsetMinutes(tz, date);
  return {
    timezone: tz,
    abbr: getTimezoneAbbr(tz, date),
    gmt_offset: formatGmtOffset(offset),
    offset_minutes: offset,
    date: getDateStringInTimezone(date, tz),
    time: formatTimeInTimezone(date, tz),
    weekday: getDayOfWeekInTimezone(date, tz),
  };
}
