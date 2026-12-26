'use client';

import React, { useState } from 'react';
import { 
  Calendar, Clock, CheckCircle2, AlertTriangle, 
  XCircle, Play, RefreshCw, Sparkles, Image as ImageIcon,
  MapPin, ShieldAlert, AlertCircle
} from 'lucide-react';
import Card from '@/components/UI/Card';
import Button from '@/components/UI/Button';
import axiosInstance from '@/lib/axios';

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
  is_mock: boolean;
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
  timezone = 'Asia/Makassar',
}) => {
  const [isTriggering, setIsTriggering] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const formatTimeOnly = (isoString?: string | null) => {
    if (!isoString) return '-';
    try {
      const date = new Date(isoString);
      return date.toLocaleTimeString('id-ID', {
        timeZone: timezone,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      });
    } catch (e) {
      return isoString;
    }
  };

  const formatWindow = (startIso?: string, endIso?: string) => {
    if (!startIso || !endIso) return '-';
    const s = formatTimeOnly(startIso);
    const e = formatTimeOnly(endIso);
    return `${s} – ${e}`;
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
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" /> Berhasil (Success)
          </span>
        );
      case 'RUNNING':
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex items-center gap-1 animate-pulse">
            <RefreshCw className="w-3 h-3 animate-spin" /> Sedang Proses
          </span>
        );
      case 'PENDING':
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 flex items-center gap-1">
            <Clock className="w-3 h-3" /> Menunggu Jadwal
          </span>
        );
      case 'MISSED':
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 flex items-center gap-1">
            <AlertTriangle className="w-3 h-3" /> Terlewat (Missed)
          </span>
        );
      case 'SKIPPED':
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border border-zinc-500/20 flex items-center gap-1">
            <AlertCircle className="w-3 h-3" /> Dilewati (Skipped)
          </span>
        );
      case 'FAILED':
      default:
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20 flex items-center gap-1">
            <XCircle className="w-3 h-3" /> Gagal (Failed)
          </span>
        );
    }
  };

  const renderJobCard = (job?: AttendanceJob, defaultTitle: string = 'Check In') => {
    if (!job) {
      return (
        <div className="p-4 rounded-2xl border border-zinc-100 dark:border-zinc-900 bg-zinc-50/50 dark:bg-zinc-900/30 flex flex-col items-center justify-center text-center py-6 gap-1">
          <Clock className="w-6 h-6 text-zinc-300 dark:text-zinc-700" />
          <span className="text-xs font-bold text-zinc-400 dark:text-zinc-500">
            Belum ada jadwal {defaultTitle} untuk hari ini
          </span>
          <span className="text-[10px] text-zinc-400 dark:text-zinc-600">
            Pastikan jadwal & absen otomatis sudah diaktifkan
          </span>
        </div>
      );
    }

    return (
      <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 shadow-sm flex flex-col gap-3">
        {/* Title & Status */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold text-zinc-900 dark:text-zinc-100 uppercase tracking-wider">
              {job.attendance_type === 'CHECK_IN' ? '☀️ Clock In' : '🌙 Clock Out'}
            </span>
            {job.is_mock && (
              <span className="text-[9px] font-black px-1.5 py-0.5 rounded-md bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-300 dark:border-purple-800">
                MOCK
              </span>
            )}
          </div>
          {renderStatusBadge(job.status)}
        </div>

        {/* Window & Scheduled Random Time */}
        <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950/40 border border-zinc-150 dark:border-zinc-850">
          <div>
            <span className="text-[9px] font-black text-zinc-400 uppercase tracking-wider block">
              Jendela 10 Menit
            </span>
            <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200 tabular-nums">
              {formatWindow(job.window_start_time, job.window_end_time)}
            </span>
          </div>

          <div>
            <span className="text-[9px] font-black text-blue-500 uppercase tracking-wider block">
              Waktu Acak Terpilih
            </span>
            <span className="text-xs font-black text-blue-600 dark:text-blue-400 tabular-nums">
              {formatTimeOnly(job.scheduled_time)}
            </span>
          </div>
        </div>

        {/* Persisted Selected Photo */}
        <div className="flex items-center gap-3 p-2.5 rounded-xl border border-zinc-150 dark:border-zinc-850 bg-white dark:bg-zinc-900">
          <div className="w-12 h-12 rounded-xl bg-zinc-100 dark:bg-zinc-800 overflow-hidden flex-shrink-0 border border-zinc-200 dark:border-zinc-700">
            {job.photo_data ? (
              <img
                src={job.photo_data}
                alt={job.photo_name || 'Foto Terpilih'}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-zinc-400">
                <ImageIcon className="w-5 h-5" />
              </div>
            )}
          </div>

          <div className="flex flex-col min-w-0 flex-1">
            <span className="text-[9px] font-black text-zinc-400 uppercase tracking-wider">
              Foto Dipilih Acak (Tersimpan)
            </span>
            <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 truncate">
              {job.photo_name || (job.photo_id ? `Foto #${job.photo_id}` : 'Belum Ada Foto')}
            </span>
            <span className="text-[9px] text-zinc-400 dark:text-zinc-500">
              Tetap sama saat percobaan ulang (retry)
            </span>
          </div>
        </div>

        {/* Location & Executed Info */}
        <div className="flex flex-col gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
          {job.location_name && (
            <div className="flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-zinc-400 flex-shrink-0" />
              <span className="truncate">Lokasi: {job.location_name}</span>
            </div>
          )}

          {job.executed_at && (
            <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
              <span>Dieksekusi pada: {formatTimeOnly(job.executed_at)}</span>
            </div>
          )}

          {job.attempts > 0 && job.status !== 'SUCCESS' && (
            <div className="text-[10px] text-zinc-400">
              Percobaan: {job.attempts} dari {job.max_attempts}
            </div>
          )}
        </div>

        {/* Last Error / Failure / Reconcile Details */}
        {job.last_error && (
          <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/20 border border-red-200/80 dark:border-red-900/40 text-[11px] text-red-700 dark:text-red-400 leading-snug">
            <strong>Detail:</strong> {job.last_error}
          </div>
        )}
      </div>
    );
  };

  return (
    <Card className="flex flex-col gap-4 bg-white dark:bg-zinc-950 border-zinc-150 dark:border-zinc-900 shadow-sm">
      {/* Card Header */}
      <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-900 pb-3">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400">
            <Calendar className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-extrabold text-zinc-900 dark:text-zinc-100 uppercase tracking-wider">
              Eksekusi Terjadwal Hari Ini
            </h3>
            <p className="text-[10px] text-zinc-400 dark:text-zinc-500 mt-0.5">
              Acak 10 menit • Foto galeri persisten • Bebas duplikasi
            </p>
          </div>
        </div>

        <button
          onClick={onRefresh}
          disabled={isLoading}
          className="p-2 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors cursor-pointer"
          title="Perbarui Status Pekerjaan"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-blue-500' : ''}`} />
        </button>
      </div>

      {actionMessage && (
        <div className="p-3 rounded-2xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-bold leading-normal shadow-md animate-in fade-in duration-300">
          {actionMessage}
        </div>
      )}

      {/* Check In Job Card */}
      {renderJobCard(checkInJob, 'Clock In')}

      {/* Check Out Job Card */}
      {renderJobCard(checkOutJob, 'Clock Out')}

      {/* Manual Trigger Worker Button for Review / Testing */}
      <div className="pt-2 border-t border-zinc-100 dark:border-zinc-900 flex flex-col gap-1.5">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={handleTriggerWorker}
          isLoading={isTriggering}
          leftIcon={<Play className="w-3.5 h-3.5 text-blue-500 fill-blue-500" />}
          className="w-full py-2.5 rounded-2xl text-xs font-bold"
        >
          {isTriggering ? 'Memproses Siklus...' : 'Uji / Jalankan Siklus Pekerja Sekarang'}
        </Button>
        <span className="text-[10px] text-zinc-400 text-center leading-relaxed">
          Pekerja background juga berjalan otomatis setiap menit di server.
        </span>
      </div>
    </Card>
  );
};

export default ScheduledJobsCard;
