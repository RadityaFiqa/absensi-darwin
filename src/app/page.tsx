'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import DashboardView from '@/features/DashboardView';
import AuthGuard from '@/components/AuthGuard';
import { useAttendanceStore } from '@/store/useAttendanceStore';

export default function DashboardPage() {
  const router = useRouter();
  const { setActionType, setCheckinId } = useAttendanceStore();

  return (
    <AuthGuard>
      <DashboardView
        onAction={(stage, checkinId) => {
          setActionType(stage);
          setCheckinId(checkinId || null);
          router.push('/selfie');
        }}
      />
    </AuthGuard>
  );
}
