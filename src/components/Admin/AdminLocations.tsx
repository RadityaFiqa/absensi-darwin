import React, { useState, useEffect } from "react";
import { Navigation, Edit, Trash2, Check, Plus } from "lucide-react";
import Card from "@/components/UI/Card";
import Button from "@/components/UI/Button";
import Input, { Textarea } from "@/components/UI/Input";
import { Alert, Badge, Checkbox, Modal, Switch } from "@/components/UI/Kenyal";
import Toast from "@/components/Toast";
import axiosInstance from "@/lib/axios";
import LoadingSpinner from "@/components/UI/LoadingSpinner";

interface Location {
  id: number;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  is_active: boolean;
}

export const AdminLocations: React.FC = () => {
  const [locations, setLocations] = useState<Location[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingLocation, setEditingLocation] = useState<Location | null>(null);

  // Form State
  const [formName, setFormName] = useState("");
  const [formAddress, setFormAddress] = useState("");
  const [formLatitude, setFormLatitude] = useState("");
  const [formLongitude, setFormLongitude] = useState("");
  const [formIsActive, setFormIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const fetchLocations = async () => {
    setLoading(true);
    try {
      const response = await axiosInstance.get('/api/locations');
      if (response.data && response.data.success) {
        setLocations(response.data.locations);
      } else {
        setError(response.data.message || 'Gagal memuat lokasi');
      }
    } catch (err: any) {
      setError(err.message || 'Terjadi kesalahan sistem');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLocations();
  }, []);

  const openAddModal = () => {
    setEditingLocation(null);
    setFormName("");
    setFormAddress("");
    setFormLatitude("");
    setFormLongitude("");
    setFormIsActive(true);
    setIsModalOpen(true);
  };

  const openEditModal = (loc: Location) => {
    setEditingLocation(loc);
    setFormName(loc.name);
    setFormAddress(loc.address || "");
    setFormLatitude(String(loc.latitude));
    setFormLongitude(String(loc.longitude));
    setFormIsActive(loc.is_active);
    setIsModalOpen(true);
  };

  const handleStatusToggle = async (loc: Location) => {
    try {
      const targetStatus = !loc.is_active;
      const response = await axiosInstance.put(`/api/locations/${loc.id}`, {
        name: loc.name,
        address: loc.address,
        latitude: loc.latitude,
        longitude: loc.longitude,
        is_active: targetStatus,
      });

      if (response.data && response.data.success) {
        setToast({ message: `Status lokasi ${loc.name} berhasil diperbarui`, type: 'success' });
        fetchLocations();
      } else {
        setToast({ message: response.data.message || 'Gagal memperbarui status lokasi', type: 'error' });
      }
    } catch (err: any) {
      setToast({ message: err.message || 'Terjadi kesalahan jaringan', type: 'error' });
    }
  };

  const handleDelete = async (loc: Location) => {
    if (!confirm(`Apakah Anda yakin ingin menghapus lokasi ${loc.name}?`)) return;

    try {
      const response = await axiosInstance.delete(`/api/locations/${loc.id}`);
      if (response.data && response.data.success) {
        setToast({ message: `Lokasi ${loc.name} berhasil dihapus`, type: 'success' });
        fetchLocations();
      } else {
        setToast({ message: response.data.message || 'Gagal menghapus lokasi', type: 'error' });
      }
    } catch (err: any) {
      setToast({ message: err.message || 'Gagal menghapus lokasi', type: 'error' });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName || !formLatitude || !formLongitude) {
      setToast({ message: 'Kolom Nama, Latitude, dan Longitude wajib diisi', type: 'error' });
      return;
    }

    const latNum = parseFloat(formLatitude);
    const lngNum = parseFloat(formLongitude);

    if (isNaN(latNum) || isNaN(lngNum)) {
      setToast({ message: 'Latitude dan Longitude harus berupa angka koordinat valid', type: 'error' });
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: formName,
        address: formAddress,
        latitude: latNum,
        longitude: lngNum,
        is_active: formIsActive,
      };

      let response;
      if (editingLocation) {
        response = await axiosInstance.put(`/api/locations/${editingLocation.id}`, payload);
      } else {
        response = await axiosInstance.post('/api/locations', payload);
      }

      if (response.data && response.data.success) {
        setToast({ message: editingLocation ? 'Lokasi berhasil diperbarui' : 'Lokasi baru berhasil disimpan', type: 'success' });
        setIsModalOpen(false);
        fetchLocations();
      } else {
        setToast({ message: response.data.message || 'Gagal menyimpan lokasi', type: 'error' });
      }
    } catch (err: any) {
      setToast({ message: err.message || 'Gagal menyimpan data lokasi', type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 w-full">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <Button onClick={openAddModal} block leftIcon={<Plus strokeWidth={2.5} />}>
        Tambah lokasi
      </Button>

      {/* Locations List */}
      {loading ? (
        <LoadingSpinner size="md" className="p-8" />
      ) : error ? (
        <Alert tone="warning" title="Lokasi gagal dimuat">
          <span className="text-sm">{error}</span>
        </Alert>
      ) : locations.length === 0 ? (
        <div className="ky-panel text-center py-10 text-ink-muted">Belum ada kantor atau gudang terdaftar.</div>
      ) : (
        <div className="flex flex-col gap-2">
          {locations.map((loc) => (
            <Card key={loc.id} className="p-4 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-heading text-lg font-medium text-ink break-words">{loc.name}</h3>
                  <div className="flex items-center gap-1.5 text-sm font-mono text-ink-muted">
                    <Navigation className="w-4 h-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                    {loc.latitude}, {loc.longitude}
                  </div>
                </div>
                <Badge tone={loc.is_active ? 'mint' : 'soft'} className="shrink-0">
                  {loc.is_active ? 'Aktif' : 'Nonaktif'}
                </Badge>
              </div>

              {loc.address && <p className="text-sm text-ink-muted whitespace-pre-line">{loc.address}</p>}

              <div className="flex items-center justify-between gap-2 pt-1">
                <Switch
                  checked={loc.is_active}
                  onChange={() => handleStatusToggle(loc)}
                  label="Aktif"
                  className="text-sm"
                />
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    className="ky-btn--icon"
                    onClick={() => openEditModal(loc)}
                    aria-label={`Ubah lokasi ${loc.name}`}
                    title="Ubah detail lokasi"
                  >
                    <Edit strokeWidth={2.5} />
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    className="ky-btn--icon"
                    onClick={() => handleDelete(loc)}
                    aria-label={`Hapus lokasi ${loc.name}`}
                    title="Hapus lokasi"
                  >
                    <Trash2 strokeWidth={2.5} />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Add/Edit Modal */}
      <Modal
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingLocation ? 'Perbarui lokasi' : 'Daftarkan lokasi baru'}
        titleId="location-modal-title"
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-4 pt-4">
          <Input
            label="Nama kantor atau gudang"
            placeholder="Contoh: Gudang BULOG Andang"
            value={formName}
            onChange={(e) => setFormName(e.target.value)}
            required
          />

          <Textarea
            label="Alamat detail"
            placeholder="Alamat lengkap lokasi"
            rows={3}
            value={formAddress}
            onChange={(e) => setFormAddress(e.target.value)}
            required
          />

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Latitude"
              placeholder="-2.681077"
              inputMode="decimal"
              value={formLatitude}
              onChange={(e) => setFormLatitude(e.target.value)}
              required
            />
            <Input
              label="Longitude"
              placeholder="115.326151"
              inputMode="decimal"
              value={formLongitude}
              onChange={(e) => setFormLongitude(e.target.value)}
              required
            />
          </div>

          <Checkbox
            checked={formIsActive}
            onChange={(e) => setFormIsActive(e.target.checked)}
            label="Lokasi aktif (tampil di pilihan karyawan)"
          />

          <div className="ky-modal__actions pt-2">
            <Button variant="secondary" onClick={() => setIsModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" isLoading={submitting} leftIcon={<Check strokeWidth={2.5} />}>
              Simpan lokasi
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default AdminLocations;
