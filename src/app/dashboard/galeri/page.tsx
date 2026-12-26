'use client';

import React from 'react';
import { PageHeader } from '@/components/UI/Kenyal';
import PhotoGalleryCard from '@/components/PhotoGallery/PhotoGalleryCard';

export default function PhotoGalleryPage() {
  return (
    <>
      <PageHeader title="Galeri foto" subtitle="Satu foto aktif dipilih acak setiap kali absen otomatis berjalan." />
      <PhotoGalleryCard />
    </>
  );
}
