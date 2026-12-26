import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { RefreshCw, X, Image as ImageIcon } from 'lucide-react';
import Button from './UI/Button';

interface QrScannerProps {
  onScanSuccess: (decodedText: string) => void;
  onCancel: () => void;
}

export const QrScanner: React.FC<QrScannerProps> = ({ onScanSuccess, onCancel }) => {
  const [error, setError] = useState<string | null>(null);
  const [permissionError, setPermissionError] = useState(false);
  const [isScanningFile, setIsScanningFile] = useState(false);
  const html5QrcodeRef = useRef<Html5Qrcode | null>(null);
  const qrRegionId = 'qr-reader-element';
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const startScanner = async () => {
    setError(null);
    setPermissionError(false);
    try {
      // Clean up previous reader if running
      if (html5QrcodeRef.current) {
        try {
          await html5QrcodeRef.current.stop();
        } catch (e) {
          // ignore error
        }
      }

      const html5Qrcode = new Html5Qrcode(qrRegionId);
      html5QrcodeRef.current = html5Qrcode;

      const config = {
        fps: 10,
        qrbox: (width: number, height: number) => {
          const size = Math.min(width, height) * 0.7;
          return { width: size, height: size };
        },
      };

      // scanner menggunakan kamera belakang
      await html5Qrcode.start(
        { facingMode: 'environment' },
        config,
        (decodedText) => {
          // Release camera resource immediately upon detection
          html5Qrcode.stop().then(() => {
            onScanSuccess(decodedText);
          }).catch((err) => {
            console.error('Failed to stop QR reader safely:', err);
            onScanSuccess(decodedText);
          });
        },
        () => {
          // ignore video frames where QR is not found
        }
      );
    } catch (err: any) {
      console.error('Error starting QR reader:', err);
      let errMsg = 'Gagal memulai pemindai QR.';
      if (err.toString().includes('NotAllowedError') || err.name === 'NotAllowedError') {
        errMsg = 'Izin kamera ditolak. Silakan izinkan kamera di browser Anda.';
        setPermissionError(true);
      } else if (err.toString().includes('NotFoundError')) {
        errMsg = 'Kamera belakang tidak ditemukan pada perangkat ini.';
      }
      setError(errMsg);
    }
  };

  const handleGalleryClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setIsScanningFile(true);

    try {
      // 1. Stop camera scanning if active
      if (html5QrcodeRef.current) {
        try {
          await html5QrcodeRef.current.stop();
        } catch (err) {
          // ignore stop error
        }
      }

      // 2. Setup reader
      let html5Qrcode = html5QrcodeRef.current;
      if (!html5Qrcode) {
        html5Qrcode = new Html5Qrcode(qrRegionId);
        html5QrcodeRef.current = html5Qrcode;
      }

      // 3. Scan file
      const decodedText = await html5Qrcode.scanFile(file, false);

      // 4. Trigger success callback
      onScanSuccess(decodedText);
    } catch (err: any) {
      console.error('Failed to decode QR code from file:', err);
      setError('Gagal membaca QR Code dari galeri. Pastikan gambar memiliki QR Code yang jelas.');

      // Attempt to restart camera
      startScanner();
    } finally {
      setIsScanningFile(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  useEffect(() => {
    startScanner();

    return () => {
      if (html5QrcodeRef.current) {
        try {
          html5QrcodeRef.current.stop().catch((e: any) => console.log('Cleanup qr reader error:', e));
        } catch (e) {
          // ignore
        }
      }
    };
  }, []);

  return (
    <div className="ky-card ky-card--hero flex flex-col items-center gap-6 w-full">
      {/* Header */}
      <div className="w-full flex items-start justify-between gap-3">
        <div>
          <h3 className="ky-card__title">Pindai kode QR</h3>
          <p className="text-sm text-ink-muted">Arahkan kamera belakang ke kode QR absensi.</p>
        </div>
        <Button variant="secondary" size="sm" className="ky-btn--icon shrink-0" onClick={onCancel} aria-label="Tutup pemindai">
          <X strokeWidth={2.5} />
        </Button>
      </div>

      {/* Reader Box */}
      <div className="relative w-full aspect-square max-w-[280px] rounded-lg overflow-hidden border border-outline bg-sunken flex items-center justify-center">
        <div
          id={qrRegionId}
          className={`w-full h-full object-cover [&_video]:object-cover [&_video]:w-full [&_video]:h-full ${error ? 'hidden' : 'block'}`}
        />

        {error ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 gap-4">
            <p className="text-sm font-bold text-danger">{error}</p>
            {permissionError && (
              <Button size="sm" variant="secondary" onClick={startScanner} leftIcon={<RefreshCw strokeWidth={2.5} />}>
                Buka kamera
              </Button>
            )}
          </div>
        ) : (
          /* Scanning guide */
          <div className="absolute inset-12 border-[3px] border-sun rounded-md pointer-events-none">
            <div
              className="w-full h-1 bg-sun absolute left-0 rounded-full"
              style={{
                animation: 'scan-line 2s ease-in-out infinite',
              }}
            />
          </div>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="w-full flex flex-col items-center gap-3">
        <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="image/*" className="hidden" />

        <Button
          variant="secondary"
          block
          onClick={handleGalleryClick}
          disabled={isScanningFile}
          leftIcon={<ImageIcon strokeWidth={2.5} />}
        >
          {isScanningFile ? 'Membaca QR...' : 'Pilih dari galeri'}
        </Button>

        <span className="text-sm text-ink-muted" role="status">
          {isScanningFile ? 'Mendekode gambar...' : 'Memindai...'}
        </span>
      </div>
    </div>
  );
};

export default QrScanner;
