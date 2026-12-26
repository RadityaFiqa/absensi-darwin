import React, { useState, useEffect } from "react";
import { Users, MapPin, Clock, Activity } from "lucide-react";
import Card from "@/components/UI/Card";
import { Alert, Badge, CardHeader } from "@/components/UI/Kenyal";
import LogEntry from "./LogEntry";
import axiosInstance from "@/lib/axios";
import LoadingSpinner from "@/components/UI/LoadingSpinner";

interface DashboardStats {
  users: { total: number; active: number };
  locations: { total: number; active: number };
  attendance: { clockIn: number; clockOut: number };
}

interface ActivityLog {
  id: number;
  employee_no: string;
  user_name: string;
  action: string;
  description: string;
  ip_address: string;
  created_at: string;
}

export const AdminDashboard: React.FC = () => {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recentLogs, setRecentLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const response = await axiosInstance.get('/api/admin/stats');
        if (response.data && response.data.success) {
          setStats(response.data.stats);
          setRecentLogs(response.data.recentLogs);
        } else {
          setError(response.data.message || 'Gagal memuat statistik');
        }
      } catch (err: any) {
        setError(err.message || 'Terjadi kesalahan sistem');
      } finally {
        setLoading(false);
      }
    };
    fetchStats();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (error) {
    return (
      <Alert tone="danger" title="Statistik gagal dimuat">
        <span className="text-sm">{error}</span>
      </Alert>
    );
  }

  const formatLogTime = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' - ' + date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
  };

  return (
    <div className="flex flex-col gap-6 w-full">
      {/* Stats */}
      <div className="grid grid-cols-2 gap-4">
        <Card className="p-4 flex flex-col gap-2">
          <span className="flex items-center justify-between text-sm text-ink-muted">
            Karyawan <Users className="w-5 h-5" strokeWidth={2.5} aria-hidden="true" />
          </span>
          <span className="font-heading text-[40px] leading-[46px] font-semibold text-ink">{stats?.users.total}</span>
          <Badge tone="mint" className="self-start">{stats?.users.active} aktif</Badge>
        </Card>

        <Card className="p-4 flex flex-col gap-2">
          <span className="flex items-center justify-between text-sm text-ink-muted">
            Lokasi <MapPin className="w-5 h-5" strokeWidth={2.5} aria-hidden="true" />
          </span>
          <span className="font-heading text-[40px] leading-[46px] font-semibold text-ink">{stats?.locations.total}</span>
          <Badge tone="mint" className="self-start">{stats?.locations.active} aktif</Badge>
        </Card>

        <Card className="col-span-2 flex flex-col gap-4">
          <CardHeader
            icon={<Clock strokeWidth={2.5} />}
            iconTone="primary"
            title="Presensi hari ini"
            caption="Rekap masuk dan pulang hari ini."
          />
          <div className="grid grid-cols-2 gap-3">
            <div className="ky-panel">
              <span className="block text-sm text-ink-muted">Clock In</span>
              <span className="font-heading text-[28px] leading-[34px] font-semibold text-ink">{stats?.attendance.clockIn}</span>
            </div>
            <div className="ky-panel">
              <span className="block text-sm text-ink-muted">Clock Out</span>
              <span className="font-heading text-[28px] leading-[34px] font-semibold text-ink">{stats?.attendance.clockOut}</span>
            </div>
          </div>
        </Card>
      </div>

      {/* Recent Activity Logs */}
      <section className="flex flex-col gap-3">
        <h2 className="font-heading text-xl font-medium text-ink flex items-center gap-2">
          <Activity className="w-5 h-5" strokeWidth={2.5} aria-hidden="true" />
          Aktivitas terbaru
        </h2>

        {recentLogs.length === 0 ? (
          <div className="ky-panel text-center py-8 text-ink-muted">Belum ada aktivitas tercatat.</div>
        ) : (
          <div className="flex flex-col gap-2">
            {recentLogs.map((log) => (
              <LogEntry
                key={log.id}
                action={log.action}
                time={formatLogTime(log.created_at)}
                description={log.description}
                userName={log.user_name || log.employee_no}
                employeeNo={log.employee_no}
                ip={log.ip_address}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export default AdminDashboard;
