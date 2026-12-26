'use client';

import React from 'react';
import { PageHeader } from '@/components/UI/Kenyal';
import LoadingSpinner from '@/components/UI/LoadingSpinner';
import ScheduledJobsCard from '@/components/Schedule/ScheduledJobsCard';
import { useScheduleData } from '@/hooks/useScheduleData';

export default function ScheduledJobsPage() {
  const { schedule, todayJobs, isLoading, isLoaded, reload } = useScheduleData();

  return (
    <>
      <PageHeader title="Eksekusi hari ini" subtitle="Absen otomatis yang dijadwalkan untuk hari ini." />
      {isLoaded ? (
        <ScheduledJobsCard jobs={todayJobs} isLoading={isLoading} onRefresh={reload} timezone={schedule.timezone} />
      ) : (
        <LoadingSpinner className="py-16" />
      )}
    </>
  );
}
