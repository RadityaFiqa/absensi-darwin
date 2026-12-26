'use client';

import React, { useState, useEffect } from "react";
import { 
  LogOut, Calendar, Clock, RefreshCw, ChevronRight, 
  Images, Settings as SettingsIcon, Code, Sparkles, CheckCircle2 
} from "lucide-react";
import Card from "@/components/UI/Card";
import Button from "@/components/UI/Button";
import { useClock } from "@/hooks/useClock";
import { useAttendance } from "@/hooks/useAttendance";
import { useAuth } from "@/hooks/useAuth";
import { formatTimeString } from "@/utils/format";
import { DEFAULT_TIMEZONE, describeTimezone, getRuntimeTimezone } from "@/lib/timezone";
import axiosInstance from "@/lib/axios";

import PhotoGalleryCard from "@/components/PhotoGallery/PhotoGalleryCard";
import ScheduleConfigSection, { ScheduleData } from "@/components/Schedule/ScheduleConfigSection";
import ScheduledJobsCard, { AttendanceJob } from "@/components/Schedule/ScheduledJobsCard";

interface DashboardViewProps {
  onAction: (stage: "check_in" | "check_out", checkinId?: string) => void;
}

type SubTabType = 'schedule' | 'gallery' | 'debug';

export const DashboardView: React.FC<DashboardViewProps> = ({ onAction }) => {
  const { attendance, isLoading, error, isValidating, forceRevalidate } = useAttendance();
  const { logout, user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  const [activeSubTab, setActiveSubTab] = useState<SubTabType>('schedule');
  const [locations, setLocations] = useState<any[]>([]);
  const [scheduleData, setScheduleData] = useState<ScheduleData>({
    is_enabled: false,
    checkin_enabled: true,
    checkin_start_time: '07:45',
    checkout_enabled: true,
    checkout_start_time: '17:00',
    working_days: [1, 2, 3, 4, 5],
    timezone: DEFAULT_TIMEZONE,
    window_minutes: 10,
    preferred_location_id: null,
  });

  // Clock follows the attendance schedule timezone, not the device's
  const clock = useClock(scheduleData.timezone);
  const { time, date } = clock;

  const [todayJobs, setTodayJobs] = useState<AttendanceJob[]>([]);
  const [activePhotosCount, setActivePhotosCount] = useState<number>(0);
  const [isScheduleLoading, setIsScheduleLoading] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [debugData, setDebugData] = useState<any>(null);
  const [isDebugLoading, setIsDebugLoading] = useState(false);

  // Load schedule and locations on mount
  const loadScheduleData = async () => {
    try {
      setIsScheduleLoading(true);
      const res = await axiosInstance.get('/api/schedule');
      if (res.data && res.data.success) {
        setScheduleData(res.data.schedule);
        setTodayJobs(res.data.today_jobs || []);
        setActivePhotosCount(res.data.stats?.enabled_photos || 0);
      }
    } catch (err: unknown) {
      console.error('Failed to load schedule data:', err);
    } finally {
      setIsScheduleLoading(false);
    }
  };

  const loadLocations = async () => {
    try {
      const res = await axiosInstance.get('/api/locations');
      if (res.data && res.data.success) {
        setLocations(res.data.locations || []);
      }
    } catch (err: unknown) {
      console.error('Failed to load locations:', err);
    }
  };

  const loadDebugInfo = async () => {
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
  };

  useEffect(() => {
    let active = true;
    const fetchInit = async () => {
      try {
        const [schedRes, locRes] = await Promise.all([
          axiosInstance.get('/api/schedule'),
          axiosInstance.get('/api/locations'),
        ]);
        if (!active) return;
        if (schedRes.data && schedRes.data.success) {
          setScheduleData(schedRes.data.schedule);
          setTodayJobs(schedRes.data.today_jobs || []);
          setActivePhotosCount(schedRes.data.stats?.enabled_photos || 0);
        }
        if (locRes.data && locRes.data.success) {
          setLocations(locRes.data.locations || []);
        }
      } catch (err: unknown) {
        console.error('Init dashboard error:', err);
      }
    };
    fetchInit();
    return () => {
      active = false;
    };
  }, []);

  const nextStage = attendance?.button_stage === "check_out" ? "check_out" : "check_in";
  const buttonText = nextStage === "check_out" ? "Clock Out Manual" : "Clock In Manual";
  const buttonGradient =
    nextStage === "check_out"
      ? "from-rose-600 to-red-600 hover:from-rose-700 hover:to-red-700 focus:ring-red-500 shadow-rose-500/20"
      : "from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 focus:ring-blue-500 shadow-blue-500/20";

  const showManualButton = !(attendance?.last_action === 2 && nextStage === "check_in");

  if (isLoading) {
    return (
      <div className="w-full max-w-md mx-auto p-4 flex flex-col justify-center min-h-[70vh] gap-4">
        <div className="flex items-center justify-between pb-4 border-b border-zinc-100 dark:border-zinc-900 animate-pulse">
          <div className="h-4 bg-zinc-200 dark:bg-zinc-800 rounded-lg w-1/3" />
          <div className="h-8 w-8 bg-zinc-200 dark:bg-zinc-800 rounded-full" />
        </div>
        <div className="space-y-4">
          <div className="h-28 bg-zinc-200 dark:bg-zinc-800/60 rounded-3xl w-full animate-pulse" />
          <div className="grid grid-cols-2 gap-4">
            <div className="h-24 bg-zinc-200 dark:bg-zinc-800/60 rounded-3xl w-full animate-pulse" />
            <div className="h-24 bg-zinc-200 dark:bg-zinc-800/60 rounded-3xl w-full animate-pulse" />
          </div>
          <div className="h-32 bg-zinc-200 dark:bg-zinc-800/60 rounded-3xl w-full animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-md mx-auto p-4 flex flex-col min-h-[90vh] justify-between pb-28">
      <div>
        {/* Header Panel */}
        <div className="flex items-center justify-between pb-4 border-b border-zinc-100 dark:border-zinc-900">
          <div>
            <h1 className="text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-widest flex items-center gap-1.5">
              <span>Aplikasi Absensi BULOG</span>
            </h1>
            <p className="text-sm font-extrabold text-zinc-900 dark:text-zinc-100 mt-0.5">
              Halo, {user?.name || 'Rekan BULOG'}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => {
                forceRevalidate();
                loadScheduleData();
              }}
              disabled={isValidating}
              className={`p-2.5 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 transition-colors cursor-pointer ${
                isValidating ? "animate-spin text-blue-500" : ""
              }`}
              title="Refresh Data"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              onClick={logout}
              className="p-2.5 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-400 hover:text-red-500 transition-colors cursor-pointer"
              title="Keluar"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {toastMessage && (
          <div className="mt-4 p-3.5 rounded-2xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-bold leading-normal shadow-md animate-in fade-in slide-in-from-top-2 duration-300">
            {toastMessage}
          </div>
        )}

        {error && (
          <div className="mt-4 p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50 text-amber-800 dark:text-amber-400 text-xs font-bold leading-normal flex items-center justify-between">
            <span>{error}</span>
          </div>
        )}

        {/* Real-time Local Digital Clock Card */}
        <Card className="mt-5 flex flex-col items-center justify-center py-6 bg-zinc-50 dark:bg-zinc-900/50 border-zinc-150 dark:border-zinc-900 shadow-inner">
          <div className="flex items-center gap-1.5 text-zinc-400 dark:text-zinc-500 mb-1">
            <Clock className="w-3.5 h-3.5" />
            <span className="text-[10px] font-bold uppercase tracking-wider">
              Waktu Presensi · {clock.abbr} ({scheduleData.timezone})
            </span>
          </div>
          <span className="text-3xl font-extrabold text-zinc-950 dark:text-zinc-50 tabular-nums tracking-tight">
            {time}
          </span>
          <div className="flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400 text-xs font-bold mt-2">
            <Calendar className="w-3.5 h-3.5" />
            <span>{date}</span>
          </div>
          {clock.deviceDiffersFromSchedule && (
            <div className="mt-3 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-[10px] font-bold text-amber-700 dark:text-amber-300 text-center">
              Perangkat ini memakai {clock.deviceAbbr} ({clock.deviceTimezone}): {clock.deviceTime}.
              Jadwal presensi tetap mengikuti {clock.abbr}.
            </div>
          )}
        </Card>

        {/* Attendance Summary */}
        <div className="grid grid-cols-2 gap-4 mt-5">
          {/* Card Clock In */}
          <Card className="relative overflow-hidden bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-900 flex flex-col gap-2">
            <div className="absolute top-0 left-0 w-1 h-full bg-emerald-500" />
            <span className="text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-widest">
              CLOCK IN
            </span>
            <span className="text-2xl font-extrabold text-zinc-800 dark:text-zinc-100 tabular-nums mt-0.5">
              {formatTimeString(
                attendance?.check_in_time || attendance?.first_check_in_time
              )}
            </span>
            <span className="text-[9px] font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wide">
              {attendance?.check_in_time || attendance?.first_check_in_time
                ? "Hadir"
                : "Belum Absen"}
            </span>
          </Card>

          {/* Card Clock Out */}
          <Card className="relative overflow-hidden bg-white dark:bg-zinc-950 border-zinc-100 dark:border-zinc-900 flex flex-col gap-2">
            <div className="absolute top-0 left-0 w-1 h-full bg-rose-500" />
            <span className="text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-widest">
              CLOCK OUT
            </span>
            <span className="text-2xl font-extrabold text-zinc-800 dark:text-zinc-100 tabular-nums mt-0.5">
              {formatTimeString(attendance?.check_out_time)}
            </span>
            <span className="text-[9px] font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wide">
              {attendance?.check_out_time ? "Pulang" : "Belum Absen"}
            </span>
          </Card>
        </div>

        {/* Sub-Tabs Navigation Strip */}
        <div className="mt-6 flex items-center bg-zinc-100 dark:bg-zinc-900/90 p-1 rounded-2xl border border-zinc-200/60 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => setActiveSubTab('schedule')}
            className={`flex-1 py-2 text-xs font-black rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              activeSubTab === 'schedule'
                ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-sm'
                : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Jadwal Otomatis</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('gallery')}
            className={`flex-1 py-2 text-xs font-black rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer relative ${
              activeSubTab === 'gallery'
                ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-sm'
                : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            <Images className="w-3.5 h-3.5" />
            <span>Galeri Foto</span>
            {activePhotosCount > 0 && (
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveSubTab('debug');
              loadDebugInfo();
            }}
            className={`flex-1 py-2 text-xs font-black rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              activeSubTab === 'debug'
                ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-sm'
                : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            <Code className="w-3.5 h-3.5" />
            <span>Debug Info</span>
          </button>
        </div>

        {/* Tab Content Panels */}
        <div className="mt-4 flex flex-col gap-4">
          {activeSubTab === 'schedule' && (
            <>
              {/* Scheduled Jobs Status Card */}
              <ScheduledJobsCard
                jobs={todayJobs}
                isLoading={isScheduleLoading}
                onRefresh={loadScheduleData}
                timezone={scheduleData.timezone}
              />

              {/* Schedule Configuration Card */}
              <ScheduleConfigSection
                schedule={scheduleData}
                locations={locations}
                onSaved={(updated) => {
                  setScheduleData(updated);
                  loadScheduleData();
                }}
                hasActivePhotos={activePhotosCount > 0}
              />
            </>
          )}

          {activeSubTab === 'gallery' && (
            <PhotoGalleryCard
              onPhotosUpdated={() => {
                loadScheduleData();
              }}
            />
          )}

          {activeSubTab === 'debug' && (
            <Card className="flex flex-col gap-3 bg-white dark:bg-zinc-950 border-zinc-150 dark:border-zinc-900 shadow-sm text-xs">
              <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-900 pb-2">
                <span className="font-extrabold uppercase tracking-wider text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
                  <Code className="w-3.5 h-3.5 text-blue-500" />
                  Inspeksi Server & Timezone
                </span>
                <button
                  type="button"
                  onClick={loadDebugInfo}
                  disabled={isDebugLoading}
                  className="p-1 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-400"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isDebugLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {debugData ? (
                <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-150 dark:border-zinc-850 font-mono text-[10px] space-y-1.5 overflow-x-auto text-zinc-600 dark:text-zinc-300">
                  {(() => {
                    // Device view is computed here, in the browser
                    const device = describeTimezone(getRuntimeTimezone());
                    const sched = debugData.schedule;
                    const row = (label: string, t?: { time: string; abbr: string; timezone: string; gmt_offset: string; date: string }) =>
                      t ? (
                        <div><strong>{label}:</strong> {t.date} {t.time} {t.abbr} <span className="text-zinc-400">({t.timezone}, {t.gmt_offset})</span></div>
                      ) : null;
                    return (
                      <>
                        <div><strong>UTC:</strong> {debugData.utc_now}</div>
                        {row('Jadwal Presensi', sched)}
                        {row('Server', debugData.server)}
                        {row('Perangkat Ini', device)}
                        <div><strong>Database:</strong> session TZ {debugData.database?.session_timezone}, CURRENT_DATE {debugData.database?.current_date}, selisih jam {debugData.database?.clock_skew_ms} ms</div>
                        {sched && (
                          <div className="border-t border-zinc-200 dark:border-zinc-800 pt-2 mt-2 space-y-1">
                            <div><strong>Jadwal Aktif:</strong> {sched.is_enabled ? 'Ya' : 'Tidak'} · Hari kerja hari ini: {sched.is_working_day ? 'Ya' : 'Tidak'} (hari {sched.weekday}, daftar {sched.working_days?.join(',')})</div>
                            <div><strong>Menit sejak 00:00 {sched.abbr}:</strong> {sched.minutes_of_day}</div>
                            <div><strong>Jendela Clock In:</strong> {sched.checkin_window?.enabled ? sched.checkin_window?.local : 'Nonaktif'} <span className="text-zinc-400">({sched.checkin_window?.start_utc})</span></div>
                            <div><strong>Jendela Clock Out:</strong> {sched.checkout_window?.enabled ? sched.checkout_window?.local : 'Nonaktif'} <span className="text-zinc-400">({sched.checkout_window?.start_utc})</span></div>
                          </div>
                        )}
                        <div className="border-t border-zinc-200 dark:border-zinc-800 pt-2 mt-2">
                          <div><strong>Active Photos in Gallery:</strong> {activePhotosCount}</div>
                        </div>
                      </>
                    );
                  })()}
                </div>
              ) : (
                <div className="py-6 text-center text-zinc-400">Memuat data debug...</div>
              )}
            </Card>
          )}
        </div>

        {/* Completion Celebration Card */}
        {attendance && attendance?.last_action == 2 && (
          <div className="mt-6 p-5 rounded-3xl border border-emerald-200 dark:border-emerald-900 bg-gradient-to-b from-emerald-50 to-white dark:from-emerald-950/30 dark:to-zinc-950/10 flex flex-col items-center text-center gap-3">
            <div className="w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-900 flex items-center justify-center shadow-sm">
              <CheckCircle2 className="w-7 h-7 text-emerald-600 dark:text-emerald-400" />
            </div>

            <div className="space-y-1">
              <h3 className="text-sm font-bold text-emerald-700 dark:text-emerald-300">
                Absensi Hari Ini Selesai 🎉
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed max-w-[260px] mx-auto">
                Terima kasih sudah bekerja keras hari ini. Sampai jumpa di hari kerja berikutnya!
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Sticky Bottom Actions Bar for Manual Punch */}
      {showManualButton && (
        <div className={`fixed ${isAdmin ? 'bottom-20' : 'bottom-0'} left-0 right-0 w-full max-w-md mx-auto p-4 bg-white/85 dark:bg-zinc-950/85 backdrop-blur-md border-t border-zinc-100 dark:border-zinc-900/60 z-20`}>
          <Button
            onClick={() => onAction(nextStage, attendance?.id)}
            className={`w-full py-4 text-sm bg-gradient-to-r shadow-lg ${buttonGradient}`}
            rightIcon={<ChevronRight className="w-4 h-4" />}
          >
            {buttonText}
          </Button>
        </div>
      )}
    </div>
  );
};

export default DashboardView;
