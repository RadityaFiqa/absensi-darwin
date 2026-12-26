'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { PageLoading } from '@/components/UI/LoadingSpinner';

/**
 * Client-side session check shared by the protected pages: same logic the
 * pages used inline before (wait for mount, send guests to /login).
 * With adminOnly, non-admin users are sent back to the dashboard.
 */
export const AuthGuard: React.FC<{ adminOnly?: boolean; children: React.ReactNode }> = ({
  adminOnly = false,
  children,
}) => {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const { isAuthenticated, user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    if (!isAuthenticated) {
      router.replace('/login');
    } else if (adminOnly && !isAdmin) {
      router.replace('/');
    }
  }, [mounted, isAuthenticated, isAdmin, adminOnly, router]);

  if (!mounted || !isAuthenticated || (adminOnly && !isAdmin)) {
    return <PageLoading />;
  }

  return <>{children}</>;
};

export default AuthGuard;
