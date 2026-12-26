'use client';

import React, { useEffect } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import Button from '@/components/UI/Button';
import Card from '@/components/UI/Card';

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Unhandled Application Error:', error);
  }, [error]);

  return (
    <div className="w-full p-4 flex flex-col justify-center min-h-[80vh]">
      <Card hero className="flex flex-col items-center gap-6 text-center">
        <span className="ky-tile w-16 h-16 text-danger">
          <AlertCircle className="!w-8 !h-8" strokeWidth={2.5} aria-hidden="true" />
        </span>
        <div className="space-y-2">
          <h2 className="font-heading text-[28px] leading-[34px] font-semibold text-ink">Terjadi masalah sistem</h2>
          <p className="text-ink-muted">
            Aplikasi mengalami kendala yang tidak terduga. Muat ulang halaman, lalu hubungi support bila masih terjadi.
          </p>
        </div>

        {error.message && (
          <div className="ky-panel w-full text-left font-mono text-sm text-ink-muted break-all">
            Detail: {error.message}
          </div>
        )}

        <Button onClick={reset} block leftIcon={<RefreshCw strokeWidth={2.5} />}>
          Muat ulang halaman
        </Button>
      </Card>
    </div>
  );
}
