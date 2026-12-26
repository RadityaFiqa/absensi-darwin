'use client';

import React, { useState } from 'react';
import { ShieldCheck, ChevronDown, Sparkles, Check, AlertCircle } from 'lucide-react';
import axiosInstance from '@/lib/axios';

interface MockModeBannerProps {
  isMockMode: boolean;
  activeScenario?: string;
  onScenarioChanged?: (newScenario: string) => void;
}

const SCENARIOS = [
  { id: 'success', label: '1. Berhasil (Success)', desc: 'Eksekusi presensi sukses & verifikasi wajah valid.' },
  { id: 'expired_session', label: '2. Sesi Kedaluwarsa (Expired Session)', desc: 'Menirukan token kadaluarsa atau sesi login mati.' },
  { id: 'invalid_photo', label: '3. Wajah Tidak Dikenali (Invalid Photo)', desc: 'Menirukan respon Darwinbox verifikasi wajah gagal.' },
  { id: 'duplicate_attendance', label: '4. Presensi Duplikat (Duplicate Attendance)', desc: 'Menirukan penolakan karena sudah absen hari ini.' },
  { id: 'timeout', label: '5. Submission Timeout & Rekonsiliasi', desc: 'Simulasi timeout jaringan & verifikasi status pasca-timeout.' },
  { id: 'server_failure', label: '6. Server Darwinbox Gangguan (Server 500)', desc: 'Simulasi HTTP 500 upstream server failure.' },
];

export const MockModeBanner: React.FC<MockModeBannerProps> = ({
  isMockMode,
  activeScenario = 'success',
  onScenarioChanged,
}) => {
  const [currentScenario, setCurrentScenario] = useState(activeScenario);
  const [isChanging, setIsChanging] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (!isMockMode) {
    return null;
  }

  const handleSelectScenario = async (newScenario: string) => {
    setIsChanging(true);
    setMessage(null);
    try {
      const res = await axiosInstance.post('/api/jobs/mock-scenario', { scenario: newScenario });
      if (res.data && res.data.success) {
        setCurrentScenario(newScenario);
        setMessage(`Skenario aktif: ${newScenario}`);
        if (onScenarioChanged) onScenarioChanged(newScenario);
        setTimeout(() => setMessage(null), 3000);
      }
    } catch (err: any) {
      console.error('Failed to update mock scenario:', err);
    } finally {
      setIsChanging(false);
    }
  };

  const selectedObj = SCENARIOS.find((s) => s.id === currentScenario) || SCENARIOS[0];

  return (
    <div className="w-full rounded-3xl bg-gradient-to-r from-violet-950/40 via-purple-950/30 to-indigo-950/40 border border-violet-800/40 p-4 shadow-sm backdrop-blur-md flex flex-col gap-3 animate-in fade-in duration-300">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-violet-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-violet-500"></span>
          </span>
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-300 border border-violet-500/30">
              🛠️ MOCK MODE AKTIF
            </span>
            <span className="text-[10px] text-zinc-400 font-semibold hidden sm:inline">
              (Outbound Production Guarded)
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 text-[10px] text-emerald-400 font-bold">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Aman untuk Pengujian</span>
        </div>
      </div>

      <p className="text-[11px] text-zinc-300 leading-relaxed">
        Panggilan live ke server Darwinbox <strong>diblokir secara ketat</strong>. Sistem menggunakan fixture mock responsif untuk menguji seluruh skenario alur tanpa risiko presensi langsung ke produksi.
      </p>

      {/* Scenario Switcher Strip */}
      <div className="flex flex-col gap-1.5 pt-2 border-t border-violet-900/30">
        <div className="flex items-center justify-between">
          <label className="text-[9px] font-black text-violet-300 uppercase tracking-wider flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-violet-400" />
            Uji Skenario Kegagalan / Keberhasilan:
          </label>
          {message && (
            <span className="text-[9px] text-emerald-400 font-bold animate-in fade-in">
              ✓ {message}
            </span>
          )}
        </div>

        <select
          value={currentScenario}
          onChange={(e) => handleSelectScenario(e.target.value)}
          disabled={isChanging}
          className="w-full py-2.5 px-3 rounded-2xl bg-zinc-900/80 border border-violet-700/50 text-xs font-bold text-violet-200 focus:outline-none focus:ring-1 focus:ring-violet-500 cursor-pointer"
        >
          {SCENARIOS.map((s) => (
            <option key={s.id} value={s.id} className="bg-zinc-950 text-white font-medium">
              {s.label}
            </option>
          ))}
        </select>

        <span className="text-[10px] text-violet-400/80 italic mt-0.5">
          ℹ️ {selectedObj.desc}
        </span>
      </div>
    </div>
  );
};

export default MockModeBanner;
