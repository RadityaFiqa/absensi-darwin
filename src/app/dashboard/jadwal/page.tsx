'use client';

import React from 'react';
import { PageHeader } from '@/components/UI/Kenyal';
import LoadingSpinner from '@/components/UI/LoadingSpinner';
import ScheduleConfigSection from '@/components/Schedule/ScheduleConfigSection';
import { useScheduleData } from '@/hooks/useScheduleData';

export default function SchedulePage() {
  const { schedule, setSchedule, locations, activePhotosCount, isLoaded, reload } = useScheduleData({
    withLocations: true,
  });

  return (
    <>
      <PageHeader title="Jadwal otomatis" subtitle="Clock In dan Clock Out berjalan sendiri di jendela acak." />
      {isLoaded ? (
        <ScheduleConfigSection
          schedule={schedule}
          locations={locations}
          onSaved={(updated) => {
            setSchedule(updated);
            reload();
          }}
          hasActivePhotos={activePhotosCount > 0}
        />
      ) : (
        <LoadingSpinner className="py-16" />
      )}
    </>
  );
}
