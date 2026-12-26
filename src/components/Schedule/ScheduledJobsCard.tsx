'use client';

import React, { useState } from 'react';
import {
  Calendar, Clock, CheckCircle2, AlertTriangle,
  XCircle, Play, RefreshCw, Image as ImageIcon,
  MapPin, AlertCircle, Sun, Moon,
} from 'lucide-react';
import Card from '@/components/UI/Card';
import Button from '@/components/UI/Button';
import { Alert, Badge, CardHeader, Stat } from '@/components/UI/Kenyal';
import axiosInstance from '@/lib/axios';
import { DEFAULT_TIMEZONE, formatTimeInTimezone, getTimezoneAbbr } from '@/lib/timezone';

export interface AttendanceJob {
  id: number;
  attendance_type: 'CHECK_IN' | 'CHECK_OUT';
  job_date: string;
  window_start_time: string;
  window_end_time: string;
  scheduled_time: string;
  photo_id?: number | null;
  photo_name?: string | null;
  photo_data?: string | null;
  location_name?: string | null;
  status: 'PENDING' | 'RUNNING' | 'SUCCESS' | 'FAILED' | 'MISSED' | 'SKIPPED';
  attempts: number;
  max_attempts: number;
  last_error?: string | null;
  executed_at?: string | null;
  result_details?: any;
}

interface ScheduledJobsCardProps {
  jobs: AttendanceJob[];
  isLoading?: boolean;
  onRefresh: () => void;
  timezone?: string;
}

export const ScheduledJobsCard: React.FC<ScheduledJobsCardProps> = ({
  jobs,
  isLoading = false,
  onRefresh,
  timezone = DEFAULT_TIMEZONE,
}) => {
  const tzAbbr = getTimezoneAbbr(timezone);
  const [isTriggering, setIsTriggering] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  // Times are shown in the schedule timezone (e.g. WITA), whatever the device uses
  const formatTimeOnly = (isoString?: string | null) => {
    if (!isoString) return '-';
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return isoString;
    return `${formatTimeInTimezone(date, timezone)} ${tzAbbr}`;
  };

  const formatWindow = (startIso?: string, endIso?: string) => {
    if (!startIso || !endIso) return '-';
    const s = formatTimeInTimezone(new Date(startIso), timezone, false);
    const e = formatTimeInTimezone(new Date(endIso), timezone, false);
    return `${s} – ${e} ${tzAbbr}`;
  };

  const handleTriggerWorker = async () => {
    setIsTriggering(true);
    setActionMessage(null);
    try {
      const res = await axiosInstance.post('/api/jobs');
      if (res.data && res.data.success) {
        setActionMessage('Siklus pekerja berhasil diproses!');
        onRefresh();
        setTimeout(() => setActionMessage(null), 4000);
      }
    } catch (err: any) {
      console.error('Failed to trigger worker:', err);
      setActionMessage(`Gagal menjalankan pekerja: ${err.message}`);
    } finally {
      setIsTriggering(false);
    }
  };

  const checkInJob = jobs.find((j) => j.attendance_type === 'CHECK_IN');
  const checkOutJob = jobs.find((j) => j.attendance_type === 'CHECK_OUT');

  const renderStatusBadge = (status: string) => {
    switch (status) {
      case 'SUCCESS':
        return <Badge tone="mint"><CheckCircle2 strokeWidth={2.5} /> Berhasil</Badge>;
      case 'RUNNING':
        return <Badge tone="primary"><RefreshCw className="animate-spin" strokeWidth={2.5} /> Sedang proses</Badge>;
      case 'PENDING':
        return <Badge tone="sun"><Clock strokeWidth={2.5} /> Menunggu jadwal</Badge>;
      case 'MISSED':
        return <Badge tone="pink"><AlertTriangle strokeWidth={2.5} /> Terlewat</Badge>;
      case 'SKIPPED':
        return <Badge tone="soft"><AlertCircle strokeWidth={2.5} /> Dilewati</Badge>;
      case 'FAILED':
      default:
        return <Badge tone="danger"><XCircle strokeWidth={2.5} /> Gagal</Badge>;
    }
  };

  const renderJobCard = (job?: AttendanceJob, defaultTitle: string = 'Check In') => {
    if (!job) {
      return (
        <div className="ky-panel flex flex-col items-center justify-center text-center py-8 gap-2">
          <Clock className="w-6 h-6 text-ink-muted" strokeWidth={2.5} aria-hidden="true" />
          <span className="font-heading font-medium text-ink">Belum ada jadwal {defaultTitle} hari ini</span>
          <span className="text-sm text-ink-muted">Pastikan jadwal dan absen otomatis sudah aktif.</span>
        </div>
      );
    }

    return (
      <div className="ky-panel flex flex-col gap-4">
        {/* Title & Status */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="font-heading text-lg font-medium text-ink flex items-center gap-2">
            {job.attendance_type === 'CHECK_IN' ? (
              <Sun className="w-5 h-5" strokeWidth={2.5} aria-hidden="true" />
            ) : (
              <Moon className="w-5 h-5" strokeWidth={2.5} aria-hidden="true" />
            )}
            {job.attendance_type === 'CHECK_IN' ? 'Clock In' : 'Clock Out'}
          </span>
          {renderStatusBadge(job.status)}
        </div>

        {/* Window & Scheduled Random Time */}
        <div className="grid grid-cols-2 gap-3">
          <Stat label="Jendela 10 menit" value={formatWindow(job.window_start_time, job.window_end_time)} />
          <Stat label="Waktu acak terpilih" value={formatTimeOnly(job.scheduled_time)} />
        </div>

        {/* Persisted Selected Photo */}
        <div className="flex items-center gap-3">
          <span className="ky-avatar ky-avatar--sm ky-avatar--sun">
            {job.photo_data ? (
              <img src={job.photo_data} alt="" />
            ) : (
              <ImageIcon className="w-5 h-5" strokeWidth={2.5} aria-hidden="true" />
            )}
          </span>
          <div className="flex flex-col min-w-0 flex-1">
            <span className="text-sm text-ink-muted">Foto terpilih (tetap sama saat dicoba ulang)</span>
            <span className="font-bold text-ink truncate">
              {job.photo_name || (job.photo_id ? `Foto #${job.photo_id}` : 'Belum ada foto')}
            </span>
          </div>
        </div>

        {/* Location & Executed Info */}
        {(job.location_name || job.executed_at || (job.attempts > 0 && job.status !== 'SUCCESS')) && (
          <div className="flex flex-col gap-1 text-sm text-ink-muted">
            {job.location_name && (
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                <span className="truncate">Lokasi: {job.location_name}</span>
              </div>
            )}
            {job.executed_at && (
              <div className="flex items-center gap-2 text-ink">
                <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                <span>Dieksekusi pada {formatTimeOnly(job.executed_at)}</span>
              </div>
            )}
            {job.attempts > 0 && job.status !== 'SUCCESS' && (
              <div>Percobaan {job.attempts} dari {job.max_attempts}</div>
            )}
          </div>
        )}

        {/* Last Error / Failure / Reconcile Details */}
        {job.last_error && (
          <Alert tone="danger" title="Detail galat">
            <span className="text-sm">{job.last_error}</span>
          </Alert>
        )}
      </div>
    );
  };

  return (
    <Card className="flex flex-col gap-5">
      <CardHeader
        icon={<Calendar strokeWidth={2.5} />}
        iconTone="sun"
        title="Eksekusi terjadwal"
        caption="Waktu acak 10 menit dengan foto galeri yang tetap."
        trailing={
          <Button
            variant="secondary"
            size="sm"
            className="ky-btn--icon"
            onClick={onRefresh}
            disabled={isLoading}
            aria-label="Perbarui status pekerjaan"
            title="Perbarui status pekerjaan"
          >
            <RefreshCw className={isLoading ? 'animate-spin' : ''} strokeWidth={2.5} />
          </Button>
        }
      />

      {actionMessage && (
        <Alert tone={actionMessage.startsWith('Gagal') ? 'danger' : 'success'}>
          <span className="text-sm">{actionMessage}</span>
        </Alert>
      )}

      {renderJobCard(checkInJob, 'Clock In')}
      {renderJobCard(checkOutJob, 'Clock Out')}

      {/* Manual Trigger Worker Button for Review / Testing */}
      <div className="flex flex-col gap-2 pt-2">
        <Button
          variant="secondary"
          block
          onClick={handleTriggerWorker}
          isLoading={isTriggering}
          leftIcon={<Play strokeWidth={2.5} />}
        >
          {isTriggering ? 'Memproses siklus...' : 'Jalankan siklus sekarang'}
        </Button>
        <span className="text-sm text-ink-muted text-center">
          Pekerja di server juga berjalan otomatis setiap menit.
        </span>
      </div>
    </Card>
  );
};

export default ScheduledJobsCard;
