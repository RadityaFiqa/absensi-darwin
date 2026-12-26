'use client';

import React from 'react';
import { PageHeader } from '@/components/UI/Kenyal';
import AdminUsers from '@/components/Admin/AdminUsers';

export default function AdminUsersPage() {
  return (
    <>
      <PageHeader title="Karyawan" subtitle="Kelola karyawan terdaftar dan perannya." />
      <AdminUsers />
    </>
  );
}
