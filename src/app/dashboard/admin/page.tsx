'use client';

import React from 'react';
import { PageHeader } from '@/components/UI/Kenyal';
import AdminDashboard from '@/components/Admin/AdminDashboard';

export default function AdminDashboardPage() {
  return (
    <>
      <PageHeader title="Ringkasan admin" subtitle="Statistik sistem presensi digital saat ini." />
      <AdminDashboard />
    </>
  );
}
