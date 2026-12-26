import { useState, useEffect } from 'react';
import { formatIndonesianDate, formatTime } from '@/utils/format';
import {
  DEFAULT_TIMEZONE,
  getRuntimeTimezone,
  getTimezoneAbbr,
  getTimezoneOffsetMinutes,
} from '@/lib/timezone';

/**
 * Live clock shown in the attendance (schedule) timezone, not the device's.
 * Also reports the device's own timezone so the UI can flag a mismatch.
 */
export const useClock = (timezone: string = DEFAULT_TIMEZONE) => {
  const [time, setTime] = useState<Date | null>(null);
  const [deviceTimezone, setDeviceTimezone] = useState<string | null>(null);

  useEffect(() => {
    setDeviceTimezone(getRuntimeTimezone());
    setTime(new Date());
    const timer = setInterval(() => {
      setTime(new Date());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const deviceDiffersFromSchedule =
    !!time && !!deviceTimezone &&
    getTimezoneOffsetMinutes(deviceTimezone, time) !== getTimezoneOffsetMinutes(timezone, time);

  return {
    time: time ? formatTime(time, timezone) : '--:--:--',
    date: time ? formatIndonesianDate(time, timezone) : 'Memuat Tanggal...',
    abbr: getTimezoneAbbr(timezone),
    rawTime: time,
    deviceTimezone,
    deviceAbbr: deviceTimezone ? getTimezoneAbbr(deviceTimezone) : null,
    deviceTime: time && deviceTimezone ? formatTime(time, deviceTimezone) : null,
    deviceDiffersFromSchedule,
  };
};

export default useClock;
