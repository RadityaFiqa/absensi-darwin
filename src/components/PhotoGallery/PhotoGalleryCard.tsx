'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Images, Upload, Trash2, Eye, CheckCircle2,
  AlertTriangle, RefreshCw, X,
} from 'lucide-react';
import Card from '@/components/UI/Card';
import Button from '@/components/UI/Button';
import { Alert, Badge, CardHeader, Modal, Switch } from '@/components/UI/Kenyal';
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
    <Card className="flex flex-col gap-5">
      <CardHeader
        icon={<Images strokeWidth={2.5} />}
        iconTone="pink"
        title="Foto presensi"
        caption="Dirotasi acak setiap absen otomatis."
        trailing={
          <Button
            variant="secondary"
            size="sm"
            className="ky-btn--icon"
            onClick={fetchPhotos}
            disabled={isLoading}
            aria-label="Segarkan galeri"
            title="Segarkan galeri"
          >
            <RefreshCw className={isLoading ? 'animate-spin' : ''} strokeWidth={2.5} />
          </Button>
        }
      />

      {/* Rotation status */}
      <div className="ky-panel flex items-center justify-between gap-3">
        <span className="text-sm text-ink-muted">Status rotasi foto</span>
        {enabledPhotosCount > 0 ? (
          <Badge tone="mint">
            <CheckCircle2 strokeWidth={2.5} />
            {enabledPhotosCount} aktif dari {photos.length} foto
          </Badge>
        ) : (
          <Badge tone="sun">
            <AlertTriangle strokeWidth={2.5} />
            0 foto aktif
          </Badge>
        )}
      </div>

      {/* Warning if 0 active photos */}
      {enabledPhotosCount === 0 && !isLoading && (
        <Alert tone="warning" title="Belum ada foto aktif">
          <span className="text-sm">
            Absen otomatis akan dilewati (SKIPPED) sampai minimal 1 foto aktif. Unggah foto lalu nyalakan
            &quot;Gunakan&quot;.
          </span>
        </Alert>
      )}

      {/* Error alert */}
      {error && (
        <Alert
          tone="danger"
          title="Galeri bermasalah"
          action={
            <button
              type="button"
              onClick={() => setError(null)}
              className="shrink-0 -m-1 grid place-items-center w-11 h-11 rounded-md cursor-pointer hover:bg-black/10"
              aria-label="Tutup pesan galat"
            >
              <X className="w-5 h-5" strokeWidth={2.5} />
            </button>
          }
        >
          <span className="text-sm">{error}</span>
        </Alert>
      )}

      {/* Upload */}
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
          variant="secondary"
          block
          onClick={() => fileInputRef.current?.click()}
          isLoading={isUploading}
          leftIcon={<Upload strokeWidth={2.5} />}
        >
          {isUploading ? 'Memverifikasi wajah dan mengunggah...' : 'Unggah foto'}
        </Button>
        <span className="text-sm text-ink-muted text-center">
          JPG atau PNG, maks. 5 MB per foto, bisa pilih beberapa. Foto dipotong persegi otomatis.
        </span>
      </div>

      {/* Photo Grid */}
      {isLoading ? (
        <div className="grid grid-cols-2 gap-3 animate-pulse" aria-busy="true">
          <div className="h-44 bg-sunken rounded-lg" />
          <div className="h-44 bg-sunken rounded-lg" />
        </div>
      ) : photos.length === 0 ? (
        <div className="ky-panel py-10 text-center flex flex-col items-center gap-2">
          <Images className="w-8 h-8 text-ink-muted" strokeWidth={2.5} aria-hidden="true" />
          <p className="font-heading font-medium text-ink">Belum ada foto di galeri</p>
          <p className="text-sm text-ink-muted max-w-xs">
            Unggah satu atau beberapa foto selfie untuk dipakai saat absen terjadwal.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {photos.map((photo) => (
            <div
              key={photo.id}
              className={`flex flex-col rounded-lg border overflow-hidden ${
                photo.is_enabled ? 'border-outline bg-surface' : 'border-outline-soft bg-sunken'
              }`}
            >
              {/* Thumbnail */}
              <button
                type="button"
                onClick={() => setPreviewPhoto(photo)}
                className="relative aspect-square w-full bg-sunken overflow-hidden cursor-pointer border-b border-outline-soft"
                aria-label={`Lihat foto ${photo.photo_name}`}
              >
                {photo.photo_data ? (
                  <img
                    src={photo.photo_data}
                    alt=""
                    className={`w-full h-full object-cover ${photo.is_enabled ? '' : 'opacity-50'}`}
                  />
                ) : (
                  <span className="w-full h-full flex items-center justify-center text-ink-muted">
                    <Images className="w-8 h-8" strokeWidth={2.5} aria-hidden="true" />
                  </span>
                )}
                <span className="absolute top-2 left-2">
                  <Badge tone={photo.is_enabled ? 'mint' : 'soft'}>{photo.is_enabled ? 'Aktif' : 'Nonaktif'}</Badge>
                </span>
                <span className="absolute top-2 right-2 grid place-items-center w-8 h-8 rounded-md bg-bg/80 text-ink">
                  <Eye className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
                </span>
              </button>

              {/* Footer */}
              <div className="p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-sm font-bold text-ink truncate" title={photo.photo_name}>
                    {photo.photo_name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPhotoToDelete(photo)}
                    className="shrink-0 -mr-2 grid place-items-center w-11 h-11 rounded-md text-danger hover:bg-sunken cursor-pointer"
                    aria-label={`Hapus foto ${photo.photo_name}`}
                    title="Hapus foto"
                  >
                    <Trash2 className="w-5 h-5" strokeWidth={2.5} />
                  </button>
                </div>
                <Switch
                  checked={photo.is_enabled}
                  onChange={() => togglePhotoStatus(photo)}
                  label="Gunakan"
                  className="text-sm"
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Preview */}
      <Modal open={!!previewPhoto} onClose={() => setPreviewPhoto(null)} title={previewPhoto?.photo_name || 'Foto'} titleId="photo-preview-title">
        {previewPhoto && (
          <div className="flex flex-col gap-4">
            <div className="w-full aspect-square rounded-lg overflow-hidden bg-sunken border border-outline-soft">
              {previewPhoto.photo_data && (
                <img src={previewPhoto.photo_data} alt={previewPhoto.photo_name} className="w-full h-full object-cover" />
              )}
            </div>
            <div className="flex items-center justify-between text-sm text-ink-muted">
              <Badge tone={previewPhoto.is_enabled ? 'mint' : 'soft'}>{previewPhoto.is_enabled ? 'Aktif' : 'Nonaktif'}</Badge>
              <span>{Math.round(previewPhoto.file_size / 1024)} KB</span>
            </div>
            <div className="ky-modal__actions">
              <Button variant="secondary" block onClick={() => setPreviewPhoto(null)}>
                Tutup pratinjau
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete confirmation */}
      <Modal open={!!photoToDelete} onClose={() => setPhotoToDelete(null)} title="Hapus foto ini?" titleId="photo-delete-title">
        {photoToDelete && (
          <>
            <p className="ky-modal__text">
              Foto <strong className="text-ink">&quot;{photoToDelete.photo_name}&quot;</strong> akan dihapus permanen dari
              rotasi absensi.
            </p>
            <div className="ky-modal__actions">
              <Button variant="secondary" onClick={() => setPhotoToDelete(null)}>
                Tetap simpan
              </Button>
              <Button variant="danger" onClick={confirmDeletePhoto} leftIcon={<Trash2 strokeWidth={2.5} />}>
                Hapus foto
              </Button>
            </div>
          </>
        )}
      </Modal>
    </Card>
  );
};

export default PhotoGalleryCard;
