import React, { useState, useEffect } from "react";
import { Search, UserPlus, Edit, Trash2, Check, Building, Briefcase } from "lucide-react";
import Card from "@/components/UI/Card";
import Button from "@/components/UI/Button";
import Input, { Select } from "@/components/UI/Input";
import { Alert, Badge, Checkbox, Modal, Switch } from "@/components/UI/Kenyal";
import Toast from "@/components/Toast";
import axiosInstance from "@/lib/axios";
import LoadingSpinner from "@/components/UI/LoadingSpinner";

interface User {
  id: number;
  employee_no: string;
  name: string;
  email: string;
  department: string;
  designation: string;
  role: 'ADMIN' | 'SUPERVISOR' | 'EMPLOYEE';
  is_active: boolean;
}

export const AdminUsers: React.FC = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Search & Filter State
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);

  // Form State
  const [formEmployeeNo, setFormEmployeeNo] = useState("");
  const [formName, setFormName] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formDepartment, setFormDepartment] = useState("");
  const [formDesignation, setFormDesignation] = useState("");
  const [formRole, setFormRole] = useState<'ADMIN' | 'SUPERVISOR' | 'EMPLOYEE'>('EMPLOYEE');
  const [formIsActive, setFormIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.append('search', search);
      if (roleFilter) params.append('role', roleFilter);
      if (statusFilter) params.append('is_active', statusFilter);

      const response = await axiosInstance.get(`/api/users?${params.toString()}`);
      if (response.data && response.data.success) {
        setUsers(response.data.users);
      } else {
        setError(response.data.message || 'Gagal memuat pengguna');
      }
    } catch (err: any) {
      setError(err.message || 'Terjadi kesalahan sistem');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      fetchUsers();
    }, 400);

    return () => clearTimeout(delayDebounceFn);
  }, [search, roleFilter, statusFilter]);

  const openAddModal = () => {
    setEditingUser(null);
    setFormEmployeeNo("");
    setFormName("");
    setFormEmail("");
    setFormDepartment("");
    setFormDesignation("");
    setFormRole("EMPLOYEE");
    setFormIsActive(true);
    setIsModalOpen(true);
  };

  const openEditModal = (user: User) => {
    setEditingUser(user);
    setFormEmployeeNo(user.employee_no);
    setFormName(user.name);
    setFormEmail(user.email);
    setFormDepartment(user.department || "");
    setFormDesignation(user.designation || "");
    setFormRole(user.role);
    setFormIsActive(user.is_active);
    setIsModalOpen(true);
  };

  const handleStatusToggle = async (user: User) => {
    try {
      const targetStatus = !user.is_active;
      const response = await axiosInstance.patch(`/api/users/${user.id}/status`, { is_active: targetStatus });
      if (response.data && response.data.success) {
        setToast({ message: `Status user ${user.name} berhasil diperbarui`, type: 'success' });
        fetchUsers();
      } else {
        setToast({ message: response.data.message || 'Gagal merubah status', type: 'error' });
      }
    } catch (err: any) {
      setToast({ message: err.message || 'Gagal memproses data', type: 'error' });
    }
  };

  const handleDelete = async (user: User) => {
    if (!confirm(`Apakah Anda yakin ingin menghapus user ${user.name} (${user.employee_no})?`)) return;

    try {
      const response = await axiosInstance.delete(`/api/users/${user.id}`);
      if (response.data && response.data.success) {
        setToast({ message: `User ${user.name} berhasil dihapus`, type: 'success' });
        fetchUsers();
      } else {
        setToast({ message: response.data.message || 'Gagal menghapus user', type: 'error' });
      }
    } catch (err: any) {
      setToast({ message: err.message || 'Gagal menghapus user', type: 'error' });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formEmployeeNo || !formName || !formEmail) {
      setToast({ message: 'Kolom Employee No, Nama, dan Email wajib diisi', type: 'error' });
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        employee_no: formEmployeeNo,
        name: formName,
        email: formEmail,
        department: formDepartment,
        designation: formDesignation,
        role: formRole,
        is_active: formIsActive,
      };

      let response;
      if (editingUser) {
        response = await axiosInstance.put(`/api/users/${editingUser.id}`, payload);
      } else {
        response = await axiosInstance.post('/api/users', payload);
      }

      if (response.data && response.data.success) {
        setToast({ message: editingUser ? 'Karyawan berhasil diperbarui' : 'Karyawan baru berhasil terdaftar', type: 'success' });
        setIsModalOpen(false);
        fetchUsers();
      } else {
        setToast({ message: response.data.message || 'Gagal menyimpan data', type: 'error' });
      }
    } catch (err: any) {
      setToast({ message: err.message || 'Gagal menyimpan data karyawan', type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const roleTone = (role: User['role']) => (role === 'ADMIN' ? 'pink' : role === 'SUPERVISOR' ? 'sun' : 'soft');

  return (
    <div className="flex flex-col gap-6 w-full">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      <Button onClick={openAddModal} block leftIcon={<UserPlus strokeWidth={2.5} />}>
        Tambah karyawan
      </Button>

      {/* Filter Bar */}
      <Card className="flex flex-col gap-4">
        <Input
          label="Cari karyawan"
          placeholder="Nama atau employee no"
          leftIcon={<Search strokeWidth={2.5} />}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="grid grid-cols-2 gap-3">
          <Select label="Peran" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
            <option value="">Semua</option>
            <option value="ADMIN">ADMIN</option>
            <option value="SUPERVISOR">SUPERVISOR</option>
            <option value="EMPLOYEE">EMPLOYEE</option>
          </Select>
          <Select label="Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">Semua</option>
            <option value="true">Aktif</option>
            <option value="false">Nonaktif</option>
          </Select>
        </div>
      </Card>

      {/* Users List */}
      {loading ? (
        <LoadingSpinner size="md" className="p-8" />
      ) : error ? (
        <Alert tone="warning" title="Karyawan gagal dimuat">
          <span className="text-sm">{error}</span>
        </Alert>
      ) : users.length === 0 ? (
        <div className="ky-panel text-center py-10 text-ink-muted">Tidak ada karyawan yang cocok dengan pencarian.</div>
      ) : (
        <div className="flex flex-col gap-2">
          {users.map((user) => (
            <Card key={user.id} className="p-4 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-heading text-lg font-medium text-ink break-words">{user.name}</h3>
                  <div className="text-sm font-mono text-ink-muted">No {user.employee_no}</div>
                  <div className="text-sm text-ink-muted break-all">{user.email}</div>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <Badge tone={roleTone(user.role)}>{user.role}</Badge>
                  <Badge tone={user.is_active ? 'mint' : 'soft'}>{user.is_active ? 'Aktif' : 'Nonaktif'}</Badge>
                </div>
              </div>

              {(user.department || user.designation) && (
                <div className="flex gap-3 flex-wrap items-center text-sm text-ink-muted">
                  {user.department && (
                    <span className="flex items-center gap-1">
                      <Building className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
                      {user.department}
                    </span>
                  )}
                  {user.designation && (
                    <span className="flex items-center gap-1">
                      <Briefcase className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
                      {user.designation}
                    </span>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <Switch
                  checked={user.is_active}
                  onChange={() => handleStatusToggle(user)}
                  label="Aktif"
                  className="text-sm"
                />
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    className="ky-btn--icon"
                    onClick={() => openEditModal(user)}
                    aria-label={`Ubah karyawan ${user.name}`}
                    title="Ubah detail"
                  >
                    <Edit strokeWidth={2.5} />
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    className="ky-btn--icon"
                    onClick={() => handleDelete(user)}
                    aria-label={`Hapus karyawan ${user.name}`}
                    title="Hapus karyawan"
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
        title={editingUser ? 'Perbarui karyawan' : 'Daftarkan karyawan baru'}
        titleId="user-modal-title"
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-4 pt-4">
          <Input
            label="Employee number (Darwinbox)"
            placeholder="Contoh: 0326056"
            value={formEmployeeNo}
            onChange={(e) => setFormEmployeeNo(e.target.value)}
            required
          />
          <Input
            label="Nama lengkap"
            placeholder="Nama sesuai Darwinbox"
            value={formName}
            onChange={(e) => setFormName(e.target.value)}
            required
          />
          <Input
            label="Email resmi"
            placeholder="nama@perumbulog.onmicrosoft.com"
            type="email"
            value={formEmail}
            onChange={(e) => setFormEmail(e.target.value)}
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Departemen"
              placeholder="Contoh: TI"
              value={formDepartment}
              onChange={(e) => setFormDepartment(e.target.value)}
            />
            <Input
              label="Jabatan"
              placeholder="Contoh: Developer"
              value={formDesignation}
              onChange={(e) => setFormDesignation(e.target.value)}
            />
          </div>
          <Select label="Peran" value={formRole} onChange={(e) => setFormRole(e.target.value as any)}>
            <option value="EMPLOYEE">EMPLOYEE</option>
            <option value="SUPERVISOR">SUPERVISOR</option>
            <option value="ADMIN">ADMIN</option>
          </Select>
          <Checkbox
            checked={formIsActive}
            onChange={(e) => setFormIsActive(e.target.checked)}
            label="Karyawan aktif (bisa mengakses aplikasi)"
          />

          <div className="ky-modal__actions pt-2">
            <Button variant="secondary" onClick={() => setIsModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" isLoading={submitting} leftIcon={<Check strokeWidth={2.5} />}>
              Simpan karyawan
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default AdminUsers;
