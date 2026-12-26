import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { Alert } from './UI/Kenyal';

interface ToastProps {
  message: string;
  type?: 'success' | 'error' | 'info';
  onClose: () => void;
  duration?: number;
}

const TONE = { success: 'success', error: 'danger', info: 'info' } as const;
const TITLE = { success: 'Berhasil', error: 'Terjadi galat', info: 'Info' };

export const Toast: React.FC<ToastProps> = ({ message, type = 'info', onClose, duration = 4000 }) => {
  useEffect(() => {
    const timer = setTimeout(() => {
      onClose();
    }, duration);
    return () => clearTimeout(timer);
  }, [onClose, duration]);

  return (
    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-sm">
      <Alert
        tone={TONE[type]}
        title={TITLE[type]}
        action={
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 -m-1 grid place-items-center w-11 h-11 rounded-md cursor-pointer hover:bg-black/10"
            aria-label="Tutup pesan"
          >
            <X className="w-5 h-5" strokeWidth={2.5} />
          </button>
        }
      >
        <span className="text-sm">{message}</span>
      </Alert>
    </div>
  );
};

export default Toast;
