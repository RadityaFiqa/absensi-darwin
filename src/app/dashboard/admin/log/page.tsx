'use client';

import React from 'react';
import { PageHeader } from '@/components/UI/Kenyal';
import AdminLogs from '@/components/Admin/AdminLogs';

export default function AdminLogsPage() {
  return (
    <>
      <PageHeader title="Log aktivitas" subtitle="Jejak audit seluruh aksi pengguna dalam aplikasi." />
      <AdminLogs />
    </>
  );
}
