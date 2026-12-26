import type { MetadataRoute } from 'next';

// Installable PWA. Colours follow the Kenyal dark theme (--bg #16181f).
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Absensi BULOG',
    short_name: 'Absensi BULOG',
    description: 'Sistem Presensi Digital Mobile - Perum BULOG Kantor Wilayah Kalimantan Selatan',
    lang: 'id',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#16181f',
    theme_color: '#16181f',
    icons: [
      { src: '/android-chrome-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/android-chrome-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icon-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
