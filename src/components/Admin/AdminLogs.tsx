import React, { useState, useEffect } from "react";
import { ChevronLeft, ChevronRight, Filter } from "lucide-react";
import Card from "@/components/UI/Card";
import Button from "@/components/UI/Button";
import Input, { Select } from "@/components/UI/Input";
import { Alert, CardHeader } from "@/components/UI/Kenyal";
import LogEntry from "./LogEntry";
import axiosInstance from "@/lib/axios";
import LoadingSpinner from "@/components/UI/LoadingSpinner";

interface ActivityLog {
  id: number;
  employee_no: string;
  user_name: string;
  action: string;
  description: string;
  ip_address: string;
  user_agent: string;
  created_at: string;
}

export const AdminLogs: React.FC = () => {
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [employeeNo, setEmployeeNo] = useState("");
  const [action, setAction] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  // Pagination
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const limit = 10;

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.append('page', String(page));
      params.append('limit', String(limit));
      
      if (employeeNo) params.append('employee_no', employeeNo.trim());
      if (action) params.append('action', action);
      if (startDate) params.append('startDate', startDate);
      if (endDate) params.append('endDate', endDate);

      const response = await axiosInstance.get(`/api/activity-logs?${params.toString()}`);
      if (response.data && response.data.success) {
        setLogs(response.data.logs);
        setTotalPages(response.data.totalPages || 1);
        setTotalItems(response.data.total || 0);
      } else {
        setError(response.data.message || 'Gagal memuat log aktivitas');
      }
    } catch (err: any) {
      setError(err.message || 'Terjadi kesalahan sistem');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [page, action, startDate, endDate]);

  // Handle employee number search with debounce
  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      if (page !== 1) {
        setPage(1); // Reset to page 1 for new searches
      } else {
        fetchLogs();
      }
    }, 500);

    return () => clearTimeout(delayDebounceFn);
  }, [employeeNo]);

  const handleClearFilters = () => {
    setEmployeeNo("");
    setAction("");
    setStartDate("");
    setEndDate("");
    setPage(1);
  };

  const formatLogDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    }) + ' ' + date.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  };

  const hasFilters = !!(employeeNo || action || startDate || endDate);

  return (
    <div className="flex flex-col gap-6 w-full">
      {/* Filters */}
      <Card className="flex flex-col gap-4">
        <CardHeader
          icon={<Filter strokeWidth={2.5} />}
          title="Filter pencarian"
          trailing={
            hasFilters ? (
              <Button variant="secondary" size="sm" onClick={handleClearFilters}>
                Hapus filter
              </Button>
            ) : undefined
          }
        />

        <Input
          label="Employee No"
          placeholder="Cari Employee No (Darwinbox)"
          value={employeeNo}
          onChange={(e) => setEmployeeNo(e.target.value)}
        />

        <Select
          label="Aksi"
          value={action}
          onChange={(e) => {
            setAction(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Semua aksi</option>
          <option value="LOGIN">LOGIN</option>
          <option value="LOGOUT">LOGOUT</option>
          <option value="CLOCK_IN">CLOCK_IN</option>
          <option value="CLOCK_OUT">CLOCK_OUT</option>
          <option value="CREATE_USER">CREATE_USER</option>
          <option value="UPDATE_USER">UPDATE_USER</option>
          <option value="DELETE_USER">DELETE_USER</option>
          <option value="CREATE_LOCATION">CREATE_LOCATION</option>
          <option value="UPDATE_LOCATION">UPDATE_LOCATION</option>
          <option value="DELETE_LOCATION">DELETE_LOCATION</option>
        </Select>

        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Mulai tanggal"
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setPage(1);
            }}
          />
          <Input
            label="Sampai tanggal"
            type="date"
            value={endDate}
            onChange={(e) => {
              setEndDate(e.target.value);
              setPage(1);
            }}
          />
        </div>
      </Card>

      {/* Logs Feed */}
      {loading ? (
        <LoadingSpinner size="md" className="p-8" />
      ) : error ? (
        <Alert tone="warning" title="Log gagal dimuat">
          <span className="text-sm">{error}</span>
        </Alert>
      ) : logs.length === 0 ? (
        <div className="ky-panel text-center py-10 text-ink-muted">Tidak ada log yang cocok dengan filter aktif.</div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="text-sm text-ink-muted">
            Menampilkan {logs.length} dari {totalItems} log aktivitas
          </div>

          <div className="flex flex-col gap-2">
            {logs.map((log) => (
              <LogEntry
                key={log.id}
                action={log.action}
                time={formatLogDate(log.created_at)}
                description={log.description}
                userName={log.user_name || log.employee_no}
                employeeNo={log.employee_no}
                ip={log.ip_address}
                userAgent={log.user_agent}
              />
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex justify-between items-center gap-2 pt-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                leftIcon={<ChevronLeft strokeWidth={2.5} />}
              >
                Sebelumnya
              </Button>
              <span className="text-sm text-ink-muted text-center">
                {page} / {totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                rightIcon={<ChevronRight strokeWidth={2.5} />}
              >
                Berikutnya
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default AdminLogs;
