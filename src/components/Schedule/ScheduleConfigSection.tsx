'use client';

import React, { useState, useEffect } from 'react';
import { 
  Settings, Clock, Calendar, MapPin, 
  Globe, Check, Save, AlertCircle 
} from 'lucide-react';
import Card from '@/components/UI/Card';
import Button from '@/components/UI/Button';
import axiosInstance from '@/lib/axios';

const DAYS = [
  { id: 1, label: 'Sen' },
  { id: 2, label: 'Sel' },
  { id: 3, label: 'Rab' },
  { id: 4, label: 'Kam' },
  { id: 5, label: 'Jum' },
  { id: 6, label: 'Sab' },
  { id: 0, label: 'Min' },
];

const TIMEZONES = [
  { id: 'Asia/Makassar', label: 'WITA - Asia/Makassar (GMT+8)' },
  { id: 'Asia/Jakarta', label: 'WIB - Asia/Jakarta (GMT+7)' },
  { id: 'Asia/Jayapura', label: 'WIT - Asia/Jayapura (GMT+9)' },
];

export interface ScheduleData {
  is_enabled: boolean;
  checkin_enabled: boolean;
  checkin_start_time: string;
  checkout_enabled: boolean;
  checkout_start_time: string;
  working_days: number[];
  timezone: string;
  window_minutes: number;
  preferred_location_id: number | null;
}

interface ScheduleConfigSectionProps {
  schedule: ScheduleData;
  locations: any[];
  onSaved: (updatedSchedule: ScheduleData) => void;
  hasActivePhotos: boolean;
}

export const ScheduleConfigSection: React.FC<ScheduleConfigSectionProps> = ({
  schedule: initialSchedule,
  locations,
  onSaved,
  hasActivePhotos,
}) => {
  const [form, setForm] = useState<ScheduleData>(initialSchedule);
  const [isSaving, setIsSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    setForm(initialSchedule);
  }, [initialSchedule]);

  const toggleDay = (dayId: number) => {
    setForm((prev) => {
      const exists = prev.working_days.includes(dayId);
      const newDays = exists
        ? prev.working_days.filter((d) => d !== dayId)
        : [...prev.working_days, dayId].sort((a, b) => a - b);
      return { ...prev, working_days: newDays };
    });
  };

  const handleSave = async (overrideForm?: Partial<ScheduleData>) => {
    const payload = { ...form, ...overrideForm };
    setIsSaving(true);
    setToastMessage(null);
    try {
      const res = await axiosInstance.post('/api/schedule', payload);
      if (res.data && res.data.success) {
        setForm(res.data.schedule);
        onSaved(res.data.schedule);
        setToastMessage('Pengaturan jadwal berhasil disimpan!');
        setTimeout(() => setToastMessage(null), 3000);
      }
    } catch (err: any) {
      console.error('Failed to save schedule:', err);
      setToastMessage(`Gagal menyimpan: ${err.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  const toggleMasterEnable = () => {
    if (!hasActivePhotos && !form.is_enabled) {
      setToastMessage('Harap aktifkan minimal 1 foto di Galeri Foto sebelum menyalakan jadwal.');
      return;
    }
    const nextVal = !form.is_enabled;
    setForm((prev) => ({ ...prev, is_enabled: nextVal }));
    handleSave({ is_enabled: nextVal });
  };

  // Helper to compute end window preview (e.g. 07:45 -> 07:55)
  const computeWindowPreview = (startTime: string) => {
    if (!startTime) return '';
    const [h, m] = startTime.split(':').map(Number);
    const date = new Date();
    date.setHours(h, m, 0, 0);
    date.setMinutes(date.getMinutes() + (form.window_minutes || 10));
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${startTime} – ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  };

  return (
    <Card className="flex flex-col gap-4 bg-white dark:bg-zinc-950 border-zinc-150 dark:border-zinc-900 shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-900 pb-3">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400">
            <Settings className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-extrabold text-zinc-900 dark:text-zinc-100 uppercase tracking-wider">
              Konfigurasi Jadwal Presensi
            </h3>
            <p className="text-[10px] text-zinc-400 dark:text-zinc-500 mt-0.5">
              Jendela acak 10 menit • Hari kerja • Pengaturan independen
            </p>
          </div>
        </div>

        {/* Master Toggle */}
        <button
          type="button"
          onClick={toggleMasterEnable}
          className={`relative inline-flex h-6.5 w-12 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
            form.is_enabled ? 'bg-blue-600' : 'bg-zinc-200 dark:bg-zinc-800'
          }`}
          title={form.is_enabled ? 'Nonaktifkan Jadwal' : 'Aktifkan Jadwal'}
        >
          <span
            className={`pointer-events-none inline-block h-5.5 w-5.5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
              form.is_enabled ? 'translate-x-5.5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {toastMessage && (
        <div className="p-3 rounded-2xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-bold leading-normal shadow-md animate-in fade-in duration-300">
          {toastMessage}
        </div>
      )}

      {/* Check In Configuration */}
      <div className="p-3.5 rounded-2xl border border-zinc-150 dark:border-zinc-850 bg-zinc-50/60 dark:bg-zinc-900/40 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-extrabold text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-blue-500" />
            Jadwal Clock In
          </span>

          <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-zinc-600 dark:text-zinc-400">
            <input
              type="checkbox"
              checked={form.checkin_enabled}
              onChange={(e) => setForm((prev) => ({ ...prev, checkin_enabled: e.target.checked }))}
              className="rounded accent-blue-600 w-4 h-4 cursor-pointer"
            />
            <span>Aktifkan Clock In</span>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3 items-center">
          <div className="flex flex-col gap-1">
            <label className="text-[9px] font-black uppercase tracking-wider text-zinc-400">
              Waktu Mulai
            </label>
            <input
              type="time"
              value={form.checkin_start_time}
              disabled={!form.checkin_enabled}
              onChange={(e) => setForm((prev) => ({ ...prev, checkin_start_time: e.target.value }))}
              className="py-2.5 px-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs text-zinc-850 dark:text-zinc-150 font-bold focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50"
            />
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[9px] font-black uppercase tracking-wider text-blue-500">
              Jendela Acak (10 Menit)
            </span>
            <div className="py-2.5 px-3 rounded-2xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200/60 dark:border-blue-900/40 text-xs font-black text-blue-600 dark:text-blue-400 tabular-nums">
              {computeWindowPreview(form.checkin_start_time)}
            </div>
          </div>
        </div>
      </div>

      {/* Check Out Configuration */}
      <div className="p-3.5 rounded-2xl border border-zinc-150 dark:border-zinc-850 bg-zinc-50/60 dark:bg-zinc-900/40 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-extrabold text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-rose-500" />
            Jadwal Clock Out
          </span>

          <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-zinc-600 dark:text-zinc-400">
            <input
              type="checkbox"
              checked={form.checkout_enabled}
              onChange={(e) => setForm((prev) => ({ ...prev, checkout_enabled: e.target.checked }))}
              className="rounded accent-blue-600 w-4 h-4 cursor-pointer"
            />
            <span>Aktifkan Clock Out</span>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3 items-center">
          <div className="flex flex-col gap-1">
            <label className="text-[9px] font-black uppercase tracking-wider text-zinc-400">
              Waktu Mulai
            </label>
            <input
              type="time"
              value={form.checkout_start_time}
              disabled={!form.checkout_enabled}
              onChange={(e) => setForm((prev) => ({ ...prev, checkout_start_time: e.target.value }))}
              className="py-2.5 px-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs text-zinc-850 dark:text-zinc-150 font-bold focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50"
            />
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[9px] font-black uppercase tracking-wider text-rose-500">
              Jendela Acak (10 Menit)
            </span>
            <div className="py-2.5 px-3 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200/60 dark:border-rose-900/40 text-xs font-black text-rose-600 dark:text-rose-400 tabular-nums">
              {computeWindowPreview(form.checkout_start_time)}
            </div>
          </div>
        </div>
      </div>

      {/* Working Days Selector */}
      <div className="flex flex-col gap-2">
        <label className="text-[9px] font-black uppercase tracking-wider text-zinc-400 flex items-center gap-1">
          <Calendar className="w-3 h-3" />
          Hari Kerja Aktif
        </label>
        <div className="grid grid-cols-7 gap-1.5">
          {DAYS.map((day) => {
            const isSelected = form.working_days.includes(day.id);
            return (
              <button
                key={day.id}
                type="button"
                onClick={() => toggleDay(day.id)}
                className={`py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-850'
                }`}
              >
                {day.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Timezone Selector */}
      <div className="flex flex-col gap-1.5">
        <label className="text-[9px] font-black uppercase tracking-wider text-zinc-400 flex items-center gap-1">
          <Globe className="w-3 h-3" />
          Zona Waktu
        </label>
        <select
          value={form.timezone}
          onChange={(e) => setForm((prev) => ({ ...prev, timezone: e.target.value }))}
          className="py-2.5 px-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs text-zinc-850 dark:text-zinc-150 font-bold focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
        >
          {TIMEZONES.map((tz) => (
            <option key={tz.id} value={tz.id} className="text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
              {tz.label}
            </option>
          ))}
        </select>
      </div>

      {/* Preferred Location Selector */}
      <div className="flex flex-col gap-1.5">
        <label className="text-[9px] font-black uppercase tracking-wider text-zinc-400 flex items-center gap-1">
          <MapPin className="w-3 h-3" />
          Lokasi Presensi Otomatis
        </label>
        <select
          value={form.preferred_location_id || ''}
          onChange={(e) =>
            setForm((prev) => ({
              ...prev,
              preferred_location_id: e.target.value ? parseInt(e.target.value, 10) : null,
            }))
          }
          className="py-2.5 px-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs text-zinc-850 dark:text-zinc-150 font-bold focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
        >
          <option value="" className="text-zinc-400 dark:bg-zinc-950">
            -- Gunakan Lokasi Aktif Pertama --
          </option>
          {locations.map((loc) => (
            <option key={loc.id} value={loc.id} className="text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100 font-medium">
              {loc.name}
            </option>
          ))}
        </select>
      </div>

      {/* Save Button */}
      <div className="pt-2">
        <Button
          type="button"
          onClick={() => handleSave()}
          isLoading={isSaving}
          leftIcon={<Save className="w-4 h-4" />}
          className="w-full py-3 rounded-2xl text-xs font-black shadow-md cursor-pointer"
        >
          {isSaving ? 'Menyimpan Jadwal...' : 'Simpan Pengaturan Jadwal'}
        </Button>
      </div>
    </Card>
  );
};

export default ScheduleConfigSection;
