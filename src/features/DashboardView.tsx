'use client';

import React from "react";
import {
  LogOut, RefreshCw, ChevronRight, CalendarClock, ListChecks, Images, Code,
  LayoutDashboard, Users, MapPin, Activity, LogIn,
} from "lucide-react";
import Card, { LinkCard } from "@/components/UI/Card";
import Button from "@/components/UI/Button";
import { Alert, Badge } from "@/components/UI/Kenyal";
import { LogoMark } from "@/components/UI/Logo";
import { useClock } from "@/hooks/useClock";
import { useAttendance } from "@/hooks/useAttendance";
import { useAuth } from "@/hooks/useAuth";
import { useScheduleData } from "@/hooks/useScheduleData";
import { formatTimeString } from "@/utils/format";

interface DashboardViewProps {
  onAction: (stage: "check_in" | "check_out", checkinId?: string) => void;
}

type TileTone = 'primary' | 'sun' | 'pink' | 'mint' | 'neutral';

interface NavItem {
  href: string;
  title: string;
  text: string;
  icon: React.ReactNode;
  tone: TileTone;
  badge?: React.ReactNode;
}

const NavList: React.FC<{ title: string; items: NavItem[] }> = ({ title, items }) => (
  <section className="flex flex-col gap-3">
    <h2 className="font-heading text-xl font-medium text-ink">{title}</h2>
    <div className="flex flex-col gap-2">
      {items.map((item) => (
        <LinkCard key={item.href} href={item.href} className="p-4 flex items-center gap-4">
          <span className={`ky-tile ${item.tone === 'neutral' ? '' : `ky-tile--${item.tone}`}`}>{item.icon}</span>
          <span className="flex-1 min-w-0">
            <span className="flex items-center gap-2 flex-wrap">
              <span className="font-heading text-lg font-medium text-ink">{item.title}</span>
              {item.badge}
            </span>
            <span className="block text-sm text-ink-muted">{item.text}</span>
          </span>
          <ChevronRight className="w-5 h-5 text-ink-muted shrink-0" strokeWidth={2.5} aria-hidden="true" />
        </LinkCard>
      ))}
    </div>
  </section>
);

export const DashboardView: React.FC<DashboardViewProps> = ({ onAction }) => {
  const { attendance, isLoading, error, isValidating, forceRevalidate } = useAttendance();
  const { logout, user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const { schedule, activePhotosCount, isLoaded: isScheduleLoaded, reload: reloadSchedule } = useScheduleData();

  // Clock follows the attendance schedule timezone, not the device's
  const clock = useClock(schedule.timezone);

  const nextStage = attendance?.button_stage === "check_out" ? "check_out" : "check_in";
  const buttonText = nextStage === "check_out" ? "Clock Out manual" : "Clock In manual";
  const showManualButton = !(attendance?.last_action === 2 && nextStage === "check_in");

  const checkInTime = attendance?.check_in_time || attendance?.first_check_in_time;
  const checkOutTime = attendance?.check_out_time;
  const isDone = !!attendance && attendance?.last_action == 2;

  if (isLoading) {
    return (
      <div className="w-full p-4 flex flex-col gap-4 min-h-[70vh] justify-center" aria-busy="true">
        <div className="h-10 bg-sunken rounded-md w-1/2 animate-pulse" />
        <div className="h-44 bg-sunken rounded-xl w-full animate-pulse" />
        <div className="grid grid-cols-2 gap-4">
          <div className="h-28 bg-sunken rounded-lg animate-pulse" />
          <div className="h-28 bg-sunken rounded-lg animate-pulse" />
        </div>
      </div>
    );
  }

  const featureItems: NavItem[] = [
    {
      href: '/dashboard/jadwal',
      title: 'Jadwal otomatis',
      text: 'Atur jam, hari kerja, zona waktu, dan lokasi.',
      icon: <CalendarClock strokeWidth={2.5} />,
      tone: 'primary',
      badge: isScheduleLoaded ? (
        <Badge tone={schedule.is_enabled ? 'mint' : 'soft'}>{schedule.is_enabled ? 'Aktif' : 'Nonaktif'}</Badge>
      ) : undefined,
    },
    {
      href: '/dashboard/eksekusi',
      title: 'Eksekusi hari ini',
      text: 'Status absen otomatis untuk hari ini.',
      icon: <ListChecks strokeWidth={2.5} />,
      tone: 'sun',
    },
    {
      href: '/dashboard/galeri',
      title: 'Galeri foto',
      text: 'Foto yang dipakai bergantian saat absen otomatis.',
      icon: <Images strokeWidth={2.5} />,
      tone: 'pink',
      badge: isScheduleLoaded ? (
        <Badge tone={activePhotosCount > 0 ? 'mint' : 'sun'}>{activePhotosCount} aktif</Badge>
      ) : undefined,
    },
    {
      href: '/dashboard/debug',
      title: 'Info waktu dan server',
      text: 'Periksa zona waktu server, database, dan perangkat.',
      icon: <Code strokeWidth={2.5} />,
      tone: 'neutral',
    },
  ];

  const adminItems: NavItem[] = [
    { href: '/dashboard/admin', title: 'Ringkasan', text: 'Statistik dan aktivitas terbaru.', icon: <LayoutDashboard strokeWidth={2.5} />, tone: 'neutral' },
    { href: '/dashboard/admin/karyawan', title: 'Karyawan', text: 'Kelola karyawan dan perannya.', icon: <Users strokeWidth={2.5} />, tone: 'neutral' },
    { href: '/dashboard/admin/lokasi', title: 'Lokasi', text: 'Kelola kantor dan gudang presensi.', icon: <MapPin strokeWidth={2.5} />, tone: 'neutral' },
    { href: '/dashboard/admin/log', title: 'Log aktivitas', text: 'Jejak audit seluruh aksi pengguna.', icon: <Activity strokeWidth={2.5} />, tone: 'neutral' },
  ];

  return (
    <div className={`w-full p-4 flex flex-col gap-6 ${showManualButton ? 'pb-32' : 'pb-10'}`}>
      {/* Header */}
      <header className="flex items-center justify-between gap-3 pt-2">
        <div className="min-w-0 flex items-center gap-3">
          <LogoMark className="w-11 h-11 shrink-0" title="BULOG" />
          <div className="min-w-0">
          <p className="text-sm text-ink-muted">Absensi BULOG</p>
          <h1 className="font-heading text-[28px] leading-[34px] font-semibold text-ink truncate">
            Halo, {user?.name || 'Rekan BULOG'}
          </h1>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="secondary"
            size="sm"
            className="ky-btn--icon"
            onClick={() => {
              forceRevalidate();
              reloadSchedule();
            }}
            disabled={isValidating}
            aria-label="Muat ulang data"
            title="Muat ulang data"
          >
            <RefreshCw className={isValidating ? 'animate-spin' : ''} strokeWidth={2.5} />
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className="ky-btn--icon"
            onClick={logout}
            aria-label="Keluar"
            title="Keluar"
          >
            <LogOut strokeWidth={2.5} />
          </Button>
        </div>
      </header>

      {error && (
        <Alert tone="warning" title="Data presensi belum termuat">
          <span className="text-sm">{error}</span>
        </Alert>
      )}

      {/* Clock (schedule timezone) */}
      <Card hero className="flex flex-col items-center text-center gap-2 py-8">
        <span className="text-sm text-ink-muted">Waktu presensi</span>
        <span className="font-heading text-5xl leading-none font-semibold text-ink tabular-nums">{clock.time}</span>
        <div className="flex items-center gap-2 flex-wrap justify-center mt-1">
          <Badge tone="sun">{clock.abbr}</Badge>
          <span className="text-sm text-ink-muted">{clock.date}</span>
        </div>
        {clock.deviceDiffersFromSchedule && (
          <p className="mt-3 text-sm text-ink-muted max-w-[300px]">
            Perangkat ini memakai {clock.deviceAbbr} ({clock.deviceTimezone}): {clock.deviceTime}. Jadwal presensi
            tetap mengikuti {clock.abbr} ({schedule.timezone}).
          </p>
        )}
      </Card>

      {/* Today */}
      <section className="flex flex-col gap-3">
        <h2 className="font-heading text-xl font-medium text-ink">Hari ini</h2>
        <div className="grid grid-cols-2 gap-4">
          <Card className="p-4 flex flex-col gap-2">
            <span className="text-sm text-ink-muted">Clock In</span>
            <span className="font-heading text-[28px] leading-[34px] font-semibold text-ink tabular-nums">
              {formatTimeString(checkInTime)}
            </span>
            <Badge tone={checkInTime ? 'mint' : 'soft'} className="self-start">
              {checkInTime ? 'Hadir' : 'Belum absen'}
            </Badge>
          </Card>
          <Card className="p-4 flex flex-col gap-2">
            <span className="text-sm text-ink-muted">Clock Out</span>
            <span className="font-heading text-[28px] leading-[34px] font-semibold text-ink tabular-nums">
              {formatTimeString(checkOutTime)}
            </span>
            <Badge tone={checkOutTime ? 'mint' : 'soft'} className="self-start">
              {checkOutTime ? 'Pulang' : 'Belum absen'}
            </Badge>
          </Card>
        </div>

        {isDone && (
          <Alert tone="success" title="Absensi hari ini selesai">
            <span className="text-sm">Terima kasih sudah bekerja keras hari ini. Sampai jumpa di hari kerja berikutnya.</span>
          </Alert>
        )}
      </section>

      <NavList title="Absen otomatis" items={featureItems} />
      {isAdmin && <NavList title="Admin" items={adminItems} />}

      {/* Main action */}
      {showManualButton && (
        <div className="ky-actionbar">
          <Button
            block
            size="lg"
            onClick={() => onAction(nextStage, attendance?.id)}
            leftIcon={nextStage === 'check_out' ? <LogOut strokeWidth={2.5} /> : <LogIn strokeWidth={2.5} />}
          >
            {buttonText}
          </Button>
        </div>
      )}
    </div>
  );
};

export default DashboardView;
