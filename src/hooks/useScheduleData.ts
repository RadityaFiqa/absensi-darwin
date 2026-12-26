import { useCallback, useEffect, useState } from 'react';
import axiosInstance from '@/lib/axios';
import { DEFAULT_TIMEZONE } from '@/lib/timezone';
import type { ScheduleData } from '@/components/Schedule/ScheduleConfigSection';
import type { AttendanceJob } from '@/components/Schedule/ScheduledJobsCard';

export const DEFAULT_SCHEDULE: ScheduleData = {
  is_enabled: false,
  checkin_enabled: true,
  checkin_start_time: '07:45',
  checkout_enabled: true,
  checkout_start_time: '17:00',
  working_days: [1, 2, 3, 4, 5],
  timezone: DEFAULT_TIMEZONE,
  window_minutes: 10,
  preferred_location_id: null,
};

/**
 * Loads /api/schedule (and optionally /api/locations) the same way the old
 * single-page dashboard did, so each sub-page can fetch only what it shows.
 */
export const useScheduleData = ({ withLocations = false }: { withLocations?: boolean } = {}) => {
  const [schedule, setSchedule] = useState<ScheduleData>(DEFAULT_SCHEDULE);
  const [todayJobs, setTodayJobs] = useState<AttendanceJob[]>([]);
  const [activePhotosCount, setActivePhotosCount] = useState<number>(0);
  const [locations, setLocations] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);

  const applySchedule = (data: any) => {
    setSchedule(data.schedule);
    setTodayJobs(data.today_jobs || []);
    setActivePhotosCount(data.stats?.enabled_photos || 0);
  };

  const reload = useCallback(async () => {
    try {
      setIsLoading(true);
      const res = await axiosInstance.get('/api/schedule');
      if (res.data && res.data.success) {
        applySchedule(res.data);
      }
    } catch (err: unknown) {
      console.error('Failed to load schedule data:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const fetchInit = async () => {
      try {
        const [schedRes, locRes] = await Promise.all([
          axiosInstance.get('/api/schedule'),
          withLocations ? axiosInstance.get('/api/locations') : Promise.resolve(null),
        ]);
        if (!active) return;
        if (schedRes.data && schedRes.data.success) {
          applySchedule(schedRes.data);
        }
        if (locRes && locRes.data && locRes.data.success) {
          setLocations(locRes.data.locations || []);
        }
      } catch (err: unknown) {
        console.error('Init schedule data error:', err);
      } finally {
        if (active) setIsLoaded(true);
      }
    };
    fetchInit();
    return () => {
      active = false;
    };
  }, [withLocations]);

  return {
    schedule,
    setSchedule,
    todayJobs,
    activePhotosCount,
    locations,
    isLoading,
    isLoaded,
    reload,
  };
};

export default useScheduleData;
