'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import SelfieView from '@/features/SelfieView';
import { useAttendanceStore } from '@/store/useAttendanceStore';
import { PageLoading } from '@/components/UI/LoadingSpinner';

import { useAuth } from '@/hooks/useAuth';

export default function SelfiePage() {
  const router = useRouter();
  const { actionType, setWorkflowData } = useAttendanceStore();
  const [mounted, setMounted] = useState(false);
  const { isAuthenticated } = useAuth();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (mounted && !isAuthenticated) {
      router.replace('/login');
    }
  }, [mounted, isAuthenticated, router]);

  if (!mounted || !isAuthenticated) {
    return <PageLoading />;
  }

  return (
    <SelfieView
      actionType={actionType}
      onSuccess={(verId, imgBase64) => {
        setWorkflowData(verId, imgBase64);
        router.push('/confirm');
      }}
      onCancel={() => router.push('/')}
    />
  );
}
