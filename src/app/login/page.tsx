'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import LoginView from '@/features/LoginView';
import { useAuth } from '@/hooks/useAuth';
import { PageLoading } from '@/components/UI/LoadingSpinner';

export default function LoginPage() {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // A saved session (localStorage) whose cookie was missing lands here via the
  // proxy; the store has already restored the cookie, so go straight back in.
  useEffect(() => {
    if (mounted && isAuthenticated) {
      router.replace('/');
    }
  }, [mounted, isAuthenticated, router]);

  if (mounted && isAuthenticated) {
    return <PageLoading />;
  }

  return <LoginView />;
}
