'use client';

import { useEffect } from 'react';

/**
 * Registers the service worker (production only, so it never interferes with
 * dev hot reload) and asks the browser to keep this site's storage, so the
 * saved session in localStorage is not evicted under storage pressure.
 */
export default function PwaRegister() {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (navigator.storage && navigator.storage.persist) {
      navigator.storage.persisted().then((already) => {
        if (!already) navigator.storage.persist().catch(() => {});
      });
    }

    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .catch((err) => console.error('Service worker registration failed:', err));
    }
  }, []);

  return null;
}
