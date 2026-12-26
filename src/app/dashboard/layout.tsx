'use client';

import React from 'react';
import AuthGuard from '@/components/AuthGuard';

// Every page under /dashboard needs a session; the proxy also redirects guests.
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGuard>
      <div className="w-full p-4 pt-6 pb-12 flex flex-col">{children}</div>
    </AuthGuard>
  );
}
