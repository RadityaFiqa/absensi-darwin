'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import Card from '@/components/UI/Card';
import Button from '@/components/UI/Button';
import LoadingSpinner from '@/components/UI/LoadingSpinner';
import { CardHeader } from '@/components/UI/Kenyal';
import axiosInstance from '@/lib/axios';
import { describeTimezone, getRuntimeTimezone } from '@/lib/timezone';
import { useScheduleData } from '@/hooks/useScheduleData';

type TzRow = { time: string; abbr: string; timezone: string; gmt_offset: string; date: string };

const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="flex flex-col gap-0.5 py-3 border-b border-outline-soft/40 last:border-b-0">
    <span className="text-sm text-ink-muted">{label}</span>
    <span className="font-mono text-sm text-ink break-words">{children}</span>
  </div>
);

/** Server and timezone inspection panel (was the "Debug Info" tab of the dashboard). */
export const DebugView: React.FC = () => {
  const { activePhotosCount } = useScheduleData();
  const [debugData, setDebugData] = useState<any>(null);
  const [isDebugLoading, setIsDebugLoading] = useState(false);

  const loadDebugInfo = useCallback(async () => {
    try {
      setIsDebugLoading(true);
      const res = await axiosInstance.get('/api/debug/time');
      if (res.data && res.data.success) {
        setDebugData(res.data.debug_info);
      }
    } catch (err: unknown) {
      console.error('Failed to load debug info:', err);
    } finally {
      setIsDebugLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDebugInfo();
  }, [loadDebugInfo]);

  const tz = (t?: TzRow) =>
    t ? (
      <>
        {t.date} {t.time} {t.abbr} <span className="text-ink-muted">({t.timezone}, {t.gmt_offset})</span>
      </>
    ) : (
      '-'
    );

  // Device view is computed here, in the browser
  const device = describeTimezone(getRuntimeTimezone());
  const sched = debugData?.schedule;

  return (
    <Card className="flex flex-col gap-4">
      <CardHeader
        title="Inspeksi server dan zona waktu"
        caption="Bandingkan jam jadwal, server, database, dan perangkat ini."
        trailing={
          <Button
            variant="secondary"
            size="sm"
            className="ky-btn--icon"
            onClick={loadDebugInfo}
            disabled={isDebugLoading}
            aria-label="Muat ulang info debug"
          >
            <RefreshCw className={isDebugLoading ? 'animate-spin' : ''} strokeWidth={2.5} />
          </Button>
        }
      />

      {debugData ? (
        <>
          <div className="ky-panel py-1">
            <Row label="UTC">{debugData.utc_now}</Row>
            <Row label="Jadwal presensi">{tz(sched)}</Row>
            <Row label="Server">{tz(debugData.server)}</Row>
            <Row label="Perangkat ini">{tz(device)}</Row>
            <Row label="Database">
              session TZ {debugData.database?.session_timezone}, CURRENT_DATE {debugData.database?.current_date}, selisih
              jam {debugData.database?.clock_skew_ms} ms
            </Row>
          </div>

          {sched && (
            <div className="ky-panel py-1">
              <Row label="Jadwal aktif">
                {sched.is_enabled ? 'Ya' : 'Tidak'} · Hari kerja hari ini: {sched.is_working_day ? 'Ya' : 'Tidak'} (hari{' '}
                {sched.weekday}, daftar {sched.working_days?.join(',')})
              </Row>
              <Row label={`Menit sejak 00:00 ${sched.abbr}`}>{sched.minutes_of_day}</Row>
              <Row label="Jendela Clock In">
                {sched.checkin_window?.enabled ? sched.checkin_window?.local : 'Nonaktif'}{' '}
                <span className="text-ink-muted">({sched.checkin_window?.start_utc})</span>
              </Row>
              <Row label="Jendela Clock Out">
                {sched.checkout_window?.enabled ? sched.checkout_window?.local : 'Nonaktif'}{' '}
                <span className="text-ink-muted">({sched.checkout_window?.start_utc})</span>
              </Row>
            </div>
          )}

          <div className="ky-panel py-1">
            <Row label="Foto aktif di galeri">{activePhotosCount}</Row>
          </div>
        </>
      ) : isDebugLoading ? (
        <LoadingSpinner className="py-8" label="Memuat data debug" />
      ) : (
        <p className="py-6 text-center text-ink-muted">Data debug belum tersedia. Muat ulang untuk mencoba lagi.</p>
      )}
    </Card>
  );
};

export default DebugView;
