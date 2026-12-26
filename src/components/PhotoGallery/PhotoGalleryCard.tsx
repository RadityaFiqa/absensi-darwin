'use client';

import React, { useState, useEffect, useRef } from 'react';
import { 
  Images, Upload, Trash2, Eye, CheckCircle2, 
  AlertTriangle, RefreshCw, X, ShieldAlert 
} from 'lucide-react';
import Card from '@/components/UI/Card';
import Button from '@/components/UI/Button';
import axiosInstance from '@/lib/axios';

export interface UserPhoto {
  id: number;
  photo_name: string;
  file_type: string;
  file_size: number;
  is_enabled: boolean;
  created_at: string;
  photo_data?: string;
}

interface PhotoGalleryCardProps {
  onPhotosUpdated?: () => void;
}

export const PhotoGalleryCard: React.FC<PhotoGalleryCardProps> = ({ onPhotosUpdated }) => {
  const [photos, setPhotos] = useState<UserPhoto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<UserPhoto | null>(null);
  const [photoToDelete, setPhotoToDelete] = useState<UserPhoto | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const fetchPhotos = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await axiosInstance.get('/api/photos');
      if (res.data && res.data.success) {
        setPhotos(res.data.photos || []);
      }
    } catch (err: any) {
      console.error('Failed to fetch photos:', err);
      setError(err.message || 'Gagal mengambil galeri foto');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchPhotos();
  }, []);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setError(null);
    setIsUploading(true);

    const validPhotosToUpload: Array<{ name: string; data: string; type: string; size: number }> = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];

      // Validate file type
      if (!['image/jpeg', 'image/png', 'image/jpg'].includes(file.type.toLowerCase())) {
        setError(`File "${file.name}" bukan format JPG atau PNG.`);
        setIsUploading(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }

      // Validate file size (max 5MB)
      if (file.size > 5 * 1024 * 1024) {
        setError(`File "${file.name}" melebihi ukuran maksimum 5MB (${Math.round(file.size / 1024)} KB).`);
        setIsUploading(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }

      // Read file and optimize/crop into square base64 for reliable facial recognition
      try {
        const base64Data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = (event) => {
            const img = new Image();
            img.onload = () => {
              const canvas = document.createElement('canvas');
              const targetDim = 500;
              canvas.width = targetDim;
              canvas.height = targetDim;
              const ctx = canvas.getContext('2d');
              if (!ctx) {
                resolve(event.target?.result as string);
                return;
              }
              const size = Math.min(img.width, img.height);
              const sx = (img.width - size) / 2;
              const sy = (img.height - size) / 2;
              ctx.drawImage(img, sx, sy, size, size, 0, 0, targetDim, targetDim);
              const optimized = canvas.toDataURL('image/jpeg', 0.88);
              resolve(optimized);
            };
            img.onerror = () => reject(new Error(`Gagal memproses gambar: ${file.name}`));
            img.src = event.target?.result as string;
          };
          reader.onerror = (err) => reject(err);
          reader.readAsDataURL(file);
        });

        validPhotosToUpload.push({
          name: file.name.replace(/\.[^/.]+$/, ''),
          data: base64Data,
          type: 'image/jpeg',
          size: file.size,
        });
      } catch (procErr: any) {
        console.error('Photo processing error:', procErr);
        setError(procErr.message || 'Gagal memproses file foto');
        setIsUploading(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }
    }

    try {
      const res = await axiosInstance.post('/api/photos', {
        photos: validPhotosToUpload,
      }, {
        // Every photo is checked with Darwinbox face verification before saving
        timeout: 30000 + validPhotosToUpload.length * 45000,
      });

      if (res.data && res.data.success) {
        await fetchPhotos();
        if (onPhotosUpdated) onPhotosUpdated();

        // Some photos saved, some rejected by face verification
        const rejected: Array<{ name: string; message: string }> = res.data.rejected || [];
        if (rejected.length > 0) {
          setError(
            `${rejected.length} foto ditolak verifikasi wajah dan tidak disimpan: ` +
            rejected.map((r) => `"${r.name}" (${r.message})`).join('; ')
          );
        }
      }
    } catch (uploadErr: any) {
      // Includes 422: every photo was rejected by Darwinbox face verification
      console.error('Upload error:', uploadErr);
      setError(uploadErr.message || 'Gagal mengunggah foto ke server');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const togglePhotoStatus = async (photo: UserPhoto) => {
    const nextStatus = !photo.is_enabled;
    // Optimistic update
    setPhotos((prev) =>
      prev.map((p) => (p.id === photo.id ? { ...p, is_enabled: nextStatus } : p))
    );

    try {
      await axiosInstance.patch(`/api/photos/${photo.id}`, {
        is_enabled: nextStatus,
      });
      if (onPhotosUpdated) onPhotosUpdated();
    } catch (err: any) {
      console.error('Failed to toggle photo status:', err);
      // Revert optimistic update
      setPhotos((prev) =>
        prev.map((p) => (p.id === photo.id ? { ...p, is_enabled: !nextStatus } : p))
      );
      setError('Gagal mengubah status foto');
    }
  };

  const confirmDeletePhoto = async () => {
    if (!photoToDelete) return;

    const id = photoToDelete.id;
    setPhotoToDelete(null);

    // Optimistic delete
    setPhotos((prev) => prev.filter((p) => p.id !== id));

    try {
      await axiosInstance.delete(`/api/photos/${id}`);
      if (onPhotosUpdated) onPhotosUpdated();
    } catch (err: any) {
      console.error('Failed to delete photo:', err);
      fetchPhotos();
      setError('Gagal menghapus foto dari galeri');
    }
  };

  const enabledPhotosCount = photos.filter((p) => p.is_enabled).length;

  return (
    <Card className="flex flex-col gap-4 bg-white dark:bg-zinc-950 border-zinc-150 dark:border-zinc-900 shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-900 pb-3">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400">
            <Images className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-extrabold text-zinc-900 dark:text-zinc-100 uppercase tracking-wider">
              Galeri Foto Presensi
            </h3>
            <p className="text-[10px] text-zinc-400 dark:text-zinc-500 mt-0.5">
              Rotasi foto acak setiap eksekusi absensi otomatis
            </p>
          </div>
        </div>

        <button
          onClick={fetchPhotos}
          disabled={isLoading}
          className="p-2 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors cursor-pointer"
          title="Segarkan Galeri"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-blue-500' : ''}`} />
        </button>
      </div>

      {/* Counter Pill */}
      <div className="flex items-center justify-between p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-100 dark:border-zinc-850 text-xs">
        <span className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400">
          Status Rotasi Foto:
        </span>
        <div className="flex items-center gap-1.5 font-bold">
          {enabledPhotosCount > 0 ? (
            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 text-xs font-extrabold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {enabledPhotosCount} aktif dari {photos.length} foto
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-amber-500 text-xs font-extrabold animate-pulse">
              <AlertTriangle className="w-3.5 h-3.5" />
              0 foto aktif
            </span>
          )}
        </div>
      </div>

      {/* Warning if 0 active photos */}
      {enabledPhotosCount === 0 && !isLoading && (
        <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 text-amber-800 dark:text-amber-400 text-xs font-medium flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 flex-shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <div className="leading-snug text-[11px]">
            <strong>Perhatian:</strong> Tidak ada foto aktif di galeri. Pekerjaan absen otomatis akan <strong>dilewati (SKIPPED)</strong> jika tidak ada minimal 1 foto aktif.
          </div>
        </div>
      )}

      {/* Error alert */}
      {error && (
        <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 text-xs font-semibold flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="p-1 text-red-400 hover:text-red-600">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Upload button Strip */}
      <div className="flex flex-col gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/jpg"
          multiple
          className="hidden"
          onChange={handleFileSelect}
          disabled={isUploading}
        />
        <Button
          type="button"
          variant="outline"
          onClick={() => fileInputRef.current?.click()}
          isLoading={isUploading}
          leftIcon={<Upload className="w-4 h-4 text-blue-500" />}
          className="w-full py-3 rounded-2xl border-dashed border-2 border-zinc-200 dark:border-zinc-800 hover:border-blue-500 dark:hover:border-blue-500 hover:bg-blue-50/50 dark:hover:bg-blue-950/20 text-xs font-extrabold text-zinc-700 dark:text-zinc-200 transition-all cursor-pointer"
        >
          {isUploading ? 'Memverifikasi Wajah & Mengunggah...' : '+ Unggah Foto Baru (Bisa Multi-Select JPG/PNG)'}
        </Button>
        <span className="text-[10px] text-zinc-400 dark:text-zinc-500 text-center">
          Format didukung: JPG, PNG • Ukuran maks: 5MB per foto • Otomatis dipotong simetris
        </span>
      </div>

      {/* Photo Grid */}
      {isLoading ? (
        <div className="grid grid-cols-2 gap-3 py-4 animate-pulse">
          <div className="h-36 bg-zinc-200 dark:bg-zinc-900 rounded-2xl" />
          <div className="h-36 bg-zinc-200 dark:bg-zinc-900 rounded-2xl" />
        </div>
      ) : photos.length === 0 ? (
        <div className="p-8 text-center flex flex-col items-center justify-center gap-2 border border-zinc-100 dark:border-zinc-900 rounded-2xl bg-zinc-50/40 dark:bg-zinc-900/20">
          <Images className="w-8 h-8 text-zinc-300 dark:text-zinc-650" />
          <p className="text-xs font-bold text-zinc-500 dark:text-zinc-400">
            Belum ada foto dalam galeri
          </p>
          <p className="text-[10px] text-zinc-400 dark:text-zinc-550 max-w-xs">
            Unggah satu atau beberapa foto selfie Anda untuk digunakan saat absen terjadwal acak.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {photos.map((photo) => (
            <div
              key={photo.id}
              className={`group relative rounded-2xl overflow-hidden border transition-all duration-200 flex flex-col ${
                photo.is_enabled
                  ? 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm'
                  : 'border-zinc-100 dark:border-zinc-900/60 bg-zinc-50/50 dark:bg-zinc-950/40 opacity-60'
              }`}
            >
              {/* Thumbnail Container */}
              <div className="relative aspect-square w-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                {photo.photo_data ? (
                  <img
                    src={photo.photo_data}
                    alt={photo.photo_name}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-zinc-400">
                    <Images className="w-8 h-8 opacity-40" />
                  </div>
                )}

                {/* Status Badge overlay */}
                <div className="absolute top-2 left-2 z-10">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider backdrop-blur-md shadow-sm ${
                      photo.is_enabled
                        ? 'bg-emerald-500/90 text-white'
                        : 'bg-zinc-700/80 text-zinc-300'
                    }`}
                  >
                    {photo.is_enabled ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>

                {/* Preview Trigger button overlay */}
                <button
                  type="button"
                  onClick={() => setPreviewPhoto(photo)}
                  className="absolute top-2 right-2 p-1.5 rounded-full bg-black/60 text-white hover:bg-black/80 transition-colors opacity-0 group-hover:opacity-100 cursor-pointer"
                  title="Lihat Foto"
                >
                  <Eye className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Card Footer Info & Controls */}
              <div className="p-2.5 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span
                    className="text-[11px] font-bold text-zinc-800 dark:text-zinc-200 truncate max-w-[100px]"
                    title={photo.photo_name}
                  >
                    {photo.photo_name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPhotoToDelete(photo)}
                    className="p-1 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 text-zinc-400 hover:text-red-500 transition-colors cursor-pointer"
                    title="Hapus Foto"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Switch enable toggle */}
                <div className="flex items-center justify-between pt-1 border-t border-zinc-100 dark:border-zinc-850">
                  <span className="text-[9px] font-extrabold uppercase tracking-wider text-zinc-400">
                    Gunakan
                  </span>
                  <button
                    type="button"
                    onClick={() => togglePhotoStatus(photo)}
                    className={`relative inline-flex h-5 w-9 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      photo.is_enabled ? 'bg-blue-600' : 'bg-zinc-200 dark:bg-zinc-800'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                        photo.is_enabled ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Lightbox / Enlarged Preview Modal */}
      {previewPhoto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative max-w-sm w-full bg-zinc-950 border border-zinc-800 rounded-3xl p-4 shadow-2xl flex flex-col items-center gap-4">
            <div className="w-full flex items-center justify-between border-b border-zinc-900 pb-2">
              <span className="text-xs font-bold text-white truncate max-w-[200px]">
                {previewPhoto.photo_name}
              </span>
              <button
                type="button"
                onClick={() => setPreviewPhoto(null)}
                className="p-1.5 rounded-full bg-zinc-800 text-zinc-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative w-full aspect-square rounded-2xl overflow-hidden bg-zinc-900 border border-zinc-800">
              {previewPhoto.photo_data && (
                <img
                  src={previewPhoto.photo_data}
                  alt={previewPhoto.photo_name}
                  className="w-full h-full object-cover"
                />
              )}
            </div>

            <div className="w-full flex items-center justify-between text-[11px] text-zinc-400 font-medium">
              <span>Status: {previewPhoto.is_enabled ? 'Aktif' : 'Nonaktif'}</span>
              <span>{Math.round(previewPhoto.file_size / 1024)} KB</span>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {photoToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative max-w-xs w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-5 shadow-2xl flex flex-col items-center text-center gap-4">
            <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center">
              <Trash2 className="w-6 h-6" />
            </div>

            <div className="space-y-1">
              <h4 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                Hapus Foto Galeri?
              </h4>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Foto <strong>&quot;{photoToDelete.photo_name}&quot;</strong> akan dihapus permanen dari rotasi absensi.
              </p>
            </div>

            <div className="flex gap-2 w-full mt-1">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setPhotoToDelete(null)}
                className="flex-1 py-2.5 rounded-xl"
              >
                Batal
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={confirmDeletePhoto}
                className="flex-1 py-2.5 rounded-xl"
              >
                Hapus
              </Button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
};

export default PhotoGalleryCard;
