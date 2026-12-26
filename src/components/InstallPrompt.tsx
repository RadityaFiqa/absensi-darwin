'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Download, Share, SquarePlus } from 'lucide-react';
import Button from '@/components/UI/Button';
import { Modal } from '@/components/UI/Kenyal';
import { LogoMark } from '@/components/UI/Logo';

const DONE_KEY = 'absensi_install_prompt_done';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

const isIos = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// Steps in the camera flow should never be interrupted.
const HIDDEN_ON = ['/selfie', '/confirm'];

/**
 * One-time "Simpan aplikasi" popup. Android/Chrome: the browser's own install
 * prompt. iPhone/iPad: Share -> Tambahkan ke Layar Utama steps (no install API).
 * Once the user installs, dismisses, or opens the installed app, it never shows again.
 */
export default function InstallPrompt() {
  const pathname = usePathname();
  const [mode, setMode] = useState<'none' | 'android' | 'ios'>('none');
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalling, setIsInstalling] = useState(false);

  const markDone = () => {
    try {
      localStorage.setItem(DONE_KEY, '1');
    } catch {
      // storage unavailable: popup may show again, nothing else breaks
    }
    setMode('none');
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (isStandalone()) {
      localStorage.setItem(DONE_KEY, '1');
      return;
    }
    if (localStorage.getItem(DONE_KEY)) return;

    const onBeforeInstall = (e: Event) => {
      // Already handled earlier on this page: let the browser keep its own UI
      if (localStorage.getItem(DONE_KEY)) return;
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
      setMode('android');
    };
    const onInstalled = () => markDone();

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);

    let timer: ReturnType<typeof setTimeout> | undefined;
    if (isIos()) {
      timer = setTimeout(() => setMode('ios'), 1500);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
      if (timer) clearTimeout(timer);
    };
  }, []);

  const handleInstall = async () => {
    if (!deferred) return;
    setIsInstalling(true);
    try {
      await deferred.prompt();
      await deferred.userChoice;
    } catch (err) {
      console.error('Install prompt failed:', err);
    } finally {
      setIsInstalling(false);
      setDeferred(null);
      markDone();
    }
  };

  if (mode === 'none' || HIDDEN_ON.some((p) => pathname?.startsWith(p))) return null;

  return (
    <Modal open onClose={markDone} title="Simpan aplikasi" titleId="install-prompt-title">
      <div className="flex items-center gap-3 mb-4">
        <LogoMark className="w-14 h-14 shrink-0" />
        <p className="text-ink-muted">
          Pasang Absensi BULOG di layar utama supaya bisa dibuka seperti aplikasi dan sesi Anda tetap tersimpan.
        </p>
      </div>

      {mode === 'ios' && (
        <ol className="ky-panel flex flex-col gap-3 mb-6">
          <li className="flex items-center gap-3">
            <span className="ky-tile ky-tile--sun shrink-0">
              <Share strokeWidth={2.5} />
            </span>
            <span>
              Ketuk tombol <strong className="text-ink">Bagikan</strong> di Safari.
            </span>
          </li>
          <li className="flex items-center gap-3">
            <span className="ky-tile ky-tile--mint shrink-0">
              <SquarePlus strokeWidth={2.5} />
            </span>
            <span>
              Pilih <strong className="text-ink">Tambahkan ke Layar Utama</strong>, lalu ketuk Tambah.
            </span>
          </li>
        </ol>
      )}

      <div className="ky-modal__actions">
        <Button variant="secondary" onClick={markDone}>
          {mode === 'ios' ? 'Nanti saja' : 'Lain kali'}
        </Button>
        {mode === 'android' ? (
          <Button onClick={handleInstall} isLoading={isInstalling} leftIcon={<Download strokeWidth={2.5} />}>
            Pasang aplikasi
          </Button>
        ) : (
          <Button onClick={markDone}>Mengerti</Button>
        )}
      </div>
    </Modal>
  );
}
