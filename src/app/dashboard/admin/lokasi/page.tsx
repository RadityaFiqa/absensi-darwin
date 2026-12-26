'use client';

import React from 'react';
import { PageHeader } from '@/components/UI/Kenyal';
import AdminLocations from '@/components/Admin/AdminLocations';

export default function AdminLocationsPage() {
  return (
    <>
      <PageHeader title="Lokasi" subtitle="Kelola kantor dan gudang titik presensi." />
      <AdminLocations />
    </>
  );
}
