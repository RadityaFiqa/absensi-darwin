import React, { useRef } from 'react';
import { Camera, X, RefreshCw, SwitchCamera, Image as ImageIcon } from 'lucide-react';
import Button, { Spinner } from './UI/Button';

interface CameraPreviewProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  onCapture: () => void;
  onCancel: () => void;
  isLoading?: boolean;
  error: string | null;
  title: string;
  subTitle: string;
  onRetry?: () => void;
  facingMode?: 'user' | 'environment';
  onToggleFacingMode?: () => void;
  onGalleryImport?: (base64: string) => void;
}

export const CameraPreview: React.FC<CameraPreviewProps> = ({
  videoRef,
  onCapture,
  onCancel,
  isLoading = false,
  error,
  title,
  subTitle,
  onRetry,
  facingMode = 'user',
  onToggleFacingMode,
  onGalleryImport,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleGalleryClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 400;
        canvas.height = 400;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const size = Math.min(img.width, img.height);
          const sx = (img.width - size) / 2;
          const sy = (img.height - size) / 2;
          ctx.drawImage(img, sx, sy, size, size, 0, 0, 400, 400);
          const base64 = canvas.toDataURL('image/jpeg', 0.85);
          if (onGalleryImport) {
            onGalleryImport(base64);
          }
        }
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="ky-card ky-card--hero flex flex-col items-center gap-6 w-full">
      {/* Header */}
      <div className="w-full flex items-start justify-between gap-3">
        <div>
          <h3 className="ky-card__title">{title}</h3>
          <p className="text-sm text-ink-muted">{subTitle}</p>
        </div>
        <Button variant="secondary" size="sm" className="ky-btn--icon shrink-0" onClick={onCancel} aria-label="Batalkan dan kembali">
          <X strokeWidth={2.5} />
        </Button>
      </div>

      {/* Viewfinder */}
      <div className="relative w-full aspect-square max-w-[280px] rounded-full overflow-hidden border-[3px] border-primary bg-sunken flex items-center justify-center shadow-[0_8px_0_0_var(--primary-edge)] mb-2">
        {error ? (
          <div className="flex flex-col items-center justify-center text-center p-8 gap-4">
            <p className="text-sm font-bold text-danger">{error}</p>
            {onRetry && (
              <Button size="sm" variant="secondary" onClick={onRetry} leftIcon={<RefreshCw strokeWidth={2.5} />}>
                Minta akses kamera
              </Button>
            )}
          </div>
        ) : (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
          />
        )}
        {isLoading && (
          <div className="absolute inset-0 grid place-items-center bg-bg/60" role="status" aria-label="Memverifikasi wajah">
            <Spinner className="w-12 h-12 text-primary" />
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="w-full flex items-center justify-between gap-4">
        {onToggleFacingMode ? (
          <Button
            variant="secondary"
            className="ky-btn--icon"
            onClick={onToggleFacingMode}
            disabled={!!error || isLoading}
            aria-label="Ganti kamera"
            title="Ganti kamera"
          >
            <SwitchCamera strokeWidth={2.5} />
          </Button>
        ) : (
          <div className="w-12 h-12" />
        )}

        <Button
          size="lg"
          className="flex-1"
          onClick={onCapture}
          disabled={!!error || isLoading}
          isLoading={isLoading}
          leftIcon={<Camera strokeWidth={2.5} />}
        >
          {isLoading ? 'Memverifikasi...' : 'Ambil foto'}
        </Button>

        {onGalleryImport ? (
          <div>
            <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="image/*" className="hidden" />
            <Button
              variant="secondary"
              className="ky-btn--icon"
              onClick={handleGalleryClick}
              disabled={isLoading}
              aria-label="Pilih dari galeri"
              title="Pilih dari galeri"
            >
              <ImageIcon strokeWidth={2.5} />
            </Button>
          </div>
        ) : (
          <div className="w-12 h-12" />
        )}
      </div>
    </div>
  );
};

export default CameraPreview;
