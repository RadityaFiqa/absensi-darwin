'use client';

import React, { useState, useEffect } from 'react';
import { Settings, Clock, Calendar, Save } from 'lucide-react';
import Card from '@/components/UI/Card';
import Button from '@/components/UI/Button';
import { Field, Select } from '@/components/UI/Input';
import { Alert, CardHeader, Switch } from '@/components/UI/Kenyal';
import axiosInstance from '@/lib/axios';
import { INDONESIA_TIMEZONES, addMinutesToTimeString, getTimezoneAbbr } from '@/lib/timezone';

const DAYS = [
  { id: 1, label: 'Sen' },
  { id: 2, label: 'Sel' },
  { id: 3, label: 'Rab' },
  { id: 4, label: 'Kam' },
  { id: 5, label: 'Jum' },
  { id: 6, label: 'Sab' },
  { id: 0, label: 'Min' },
];

const TIMEZONES = INDONESIA_TIMEZONES;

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

  // Window preview in the selected timezone (e.g. 07:45 – 07:55 WITA).
  // Pure HH:mm arithmetic, so the device's own timezone never shifts it.
  const computeWindowPreview = (startTime: string) => {
    if (!startTime) return '';
    return `${startTime} – ${addMinutesToTimeString(startTime, form.window_minutes || 10)} ${getTimezoneAbbr(form.timezone)}`;
  };

  const renderWindowBlock = (
    kind: 'checkin' | 'checkout',
    title: string,
  ) => {
    const enabledKey = kind === 'checkin' ? 'checkin_enabled' : 'checkout_enabled';
    const timeKey = kind === 'checkin' ? 'checkin_start_time' : 'checkout_start_time';
    const enabled = form[enabledKey];
    return (
      <div className="ky-panel flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <span className="font-heading text-lg font-medium text-ink flex items-center gap-2">
            <Clock className="w-5 h-5" strokeWidth={2.5} aria-hidden="true" />
            {title}
          </span>
          <Switch
            checked={enabled}
            onChange={(checked) => setForm((prev) => ({ ...prev, [enabledKey]: checked }))}
            label={`Aktifkan ${title}`}
            hideLabel
          />
        </div>

        <div className="grid grid-cols-2 gap-3 items-start">
          <Field label="Waktu mulai">
            <input
              type="time"
              value={form[timeKey]}
              disabled={!enabled}
              onChange={(e) => setForm((prev) => ({ ...prev, [timeKey]: e.target.value }))}
              className="ky-input tabular-nums"
            />
          </Field>
          <div className="ky-field">
            <span className="ky-field__label">Jendela acak</span>
            <span className="min-h-12 flex items-center px-4 rounded-md border border-primary-edge bg-primary-soft text-ink font-bold tabular-nums">
              {computeWindowPreview(form[timeKey])}
            </span>
          </div>
        </div>
        {!enabled && <span className="text-sm text-ink-muted">{title} otomatis nonaktif.</span>}
      </div>
    );
  };

  return (
    <Card className="flex flex-col gap-6">
      <CardHeader
        icon={<Settings strokeWidth={2.5} />}
        iconTone="primary"
        title="Jadwal presensi"
        caption={`Jendela acak ${form.window_minutes || 10} menit, hanya di hari kerja.`}
      />

      {/* Master switch: saves immediately, like before */}
      <div className="ky-panel flex items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="block font-heading font-medium text-ink">Absen otomatis</span>
          <span className="block text-sm text-ink-muted">
            {form.is_enabled ? 'Aktif. Perubahan saklar langsung disimpan.' : 'Nonaktif. Nyalakan untuk mulai absen otomatis.'}
          </span>
        </div>
        <Switch
          checked={form.is_enabled}
          onChange={toggleMasterEnable}
          label={form.is_enabled ? 'Nonaktifkan jadwal' : 'Aktifkan jadwal'}
          hideLabel
        />
      </div>

      {toastMessage && (
        <Alert tone={toastMessage.startsWith('Gagal') ? 'danger' : toastMessage.startsWith('Harap') ? 'warning' : 'success'}>
          <span className="text-sm">{toastMessage}</span>
        </Alert>
      )}

      {renderWindowBlock('checkin', 'Clock In')}
      {renderWindowBlock('checkout', 'Clock Out')}

      {/* Working days */}
      <fieldset className="flex flex-col gap-2">
        <legend className="ky-field__label flex items-center gap-2 mb-2">
          <Calendar className="w-5 h-5" strokeWidth={2.5} aria-hidden="true" />
          Hari kerja
        </legend>
        <div className="grid grid-cols-7 gap-1.5">
          {DAYS.map((day) => {
            const isSelected = form.working_days.includes(day.id);
            return (
              <button
                key={day.id}
                type="button"
                onClick={() => toggleDay(day.id)}
                aria-pressed={isSelected}
                className="ky-chip px-0 text-sm"
              >
                {day.label}
              </button>
            );
          })}
        </div>
      </fieldset>

      <Select
        label="Zona waktu"
        value={form.timezone}
        onChange={(e) => setForm((prev) => ({ ...prev, timezone: e.target.value }))}
      >
        {TIMEZONES.map((tz) => (
          <option key={tz.id} value={tz.id}>
            {tz.label}
          </option>
        ))}
      </Select>

      <Select
        label="Lokasi presensi otomatis"
        help="Kosongkan untuk memakai lokasi aktif pertama."
        value={form.preferred_location_id || ''}
        onChange={(e) =>
          setForm((prev) => ({
            ...prev,
            preferred_location_id: e.target.value ? parseInt(e.target.value, 10) : null,
          }))
        }
      >
        <option value="">Gunakan lokasi aktif pertama</option>
        {locations.map((loc) => (
          <option key={loc.id} value={loc.id}>
            {loc.name}
          </option>
        ))}
      </Select>

      <Button
        onClick={() => handleSave()}
        isLoading={isSaving}
        block
        leftIcon={<Save strokeWidth={2.5} />}
      >
        {isSaving ? 'Menyimpan jadwal...' : 'Simpan jadwal'}
      </Button>
    </Card>
  );
};

export default ScheduleConfigSection;
