import { DEFAULT_TIMEZONE, formatIndonesianDateInTimezone, formatTimeInTimezone } from '@/lib/timezone';

/** "Sabtu, 26 Desember 2026" in the given timezone (defaults to the app default, not the device). */
export const formatIndonesianDate = (date: Date, timezone: string = DEFAULT_TIMEZONE): string =>
  formatIndonesianDateInTimezone(date, timezone);

/** "HH:mm:ss" in the given timezone (defaults to the app default, not the device). */
export const formatTime = (date: Date, timezone: string = DEFAULT_TIMEZONE): string =>
  formatTimeInTimezone(date, timezone);

export const formatTimeString = (timeStr: string | null | undefined): string => {
  if (!timeStr) return '--:--';
  // If format is HH:MM:SS, let's format it to HH:MM
  const parts = timeStr.split(':');
  if (parts.length >= 2) {
    return `${parts[0]}:${parts[1]}`;
  }
  return timeStr;
};
