'use client';

import React from 'react';
import AuthGuard from '@/components/AuthGuard';

// Admin pages: only users with the ADMIN role (the API routes check this too).
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AuthGuard adminOnly>{children}</AuthGuard>;
}
