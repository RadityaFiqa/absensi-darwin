'use client';

import React from 'react';
import { PageHeader } from '@/components/UI/Kenyal';
import DebugView from '@/features/DebugView';

export default function DebugPage() {
  return (
    <>
      <PageHeader title="Info waktu dan server" subtitle="Inspeksi zona waktu server, database, dan perangkat." />
      <DebugView />
    </>
  );
}
