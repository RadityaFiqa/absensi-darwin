import React, { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { MapPin, ArrowLeft, CheckCircle2, Navigation } from "lucide-react";
import Card from "@/components/UI/Card";
import Button from "@/components/UI/Button";
import Input, { Select, Textarea } from "@/components/UI/Input";
import { Badge } from "@/components/UI/Kenyal";
import Toast from "@/components/Toast";
import axiosInstance from "@/lib/axios";
import { encodeToBase64 } from "@/utils/base64";
import { getOrCreateUDID } from "@/utils/udid";
import { useAuth } from "@/hooks/useAuth";
import attendanceService from "@/services/attendance.service";
import { CheckInPayload } from "@/types";

interface ConfirmViewProps {
  verificationId: string;
  selfieBase64: string;
  actionType: "check_in" | "check_out";
  checkinId?: string | null;
  onBack: () => void;
  onSuccess: () => void;
}

interface ConfirmFormInput {
  locationId: string;
  manualName?: string;
  manualLatlng?: string;
  manualAddress?: string;
}

interface DBLocation {
  id: number;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  is_active: boolean;
}

export const ConfirmView: React.FC<ConfirmViewProps> = ({
  verificationId,
  selfieBase64,
  actionType,
  checkinId,
  onBack,
  onSuccess,
}) => {
  const { token } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSuccess, setShowSuccess] = useState(false);
  const [locations, setLocations] = useState<DBLocation[]>([]);

  // Fetch active locations on mount
  useEffect(() => {
    const fetchLocations = async () => {
      try {
        const response = await axiosInstance.get('/api/locations');
        if (response.data && response.data.success) {
          setLocations(response.data.locations);
        }
      } catch (err) {
        console.error('Gagal mengambil data lokasi:', err);
      }
    };
    fetchLocations();
  }, []);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<ConfirmFormInput>({
    defaultValues: {
      locationId: "",
    },
  });

  // Set default selection when locations are loaded
  useEffect(() => {
    if (locations.length > 0) {
      setValue("locationId", String(locations[0].id));
    }
  }, [locations, setValue]);

  const selectedLocationId = watch("locationId");
  const selectedLocation =
    locations.find((loc) => String(loc.id) === selectedLocationId) ||
    locations[0] ||
    null;

  const onSubmit = async (data: ConfirmFormInput) => {
    if (!token) {
      setError("Sesi Anda telah kedaluwarsa. Silakan masuk kembali.");
      return;
    }

    setIsLoading(true);
    setError(null);

    let locationStr = "";
    let latlngStr = "";

    if (data.locationId === "manual") {
      locationStr = data.manualAddress || "";
      latlngStr = data.manualLatlng || "";
    } else {
      const selectedLoc =
        locations.find((loc) => String(loc.id) === data.locationId) ||
        locations[0];
      if (selectedLoc) {
        locationStr = selectedLoc.address;
        latlngStr = `${selectedLoc.latitude},${selectedLoc.longitude}`;
      }
    }

    const base64Location = encodeToBase64(locationStr);
    const udid = getOrCreateUDID();
    const inOutVal = actionType === "check_out" ? 2 : 1;

    try {
      const payload: CheckInPayload = {
        latlng: latlngStr,
        verification_id: verificationId,
        in_out: inOutVal,
        location_type: "1",
        location: base64Location,
        message: "",
        udid: udid,
        token: token,
        ...(inOutVal === 2 && checkinId ? { checkin_id: checkinId } : {}),
      };

      const response = await attendanceService.submitCheckIn(payload);

      if (response.status === 1) {
        setShowSuccess(true);
        setTimeout(() => {
          onSuccess();
        }, 2200);
      } else {
        setError(
          response.error || "Gagal merekam data absensi. Silakan hubungi admin."
        );
      }
    } catch (err: any) {
      setError(err.message || "Gagal mengirimkan data presensi.");
    } finally {
      setIsLoading(false);
    }
  };

  const actionText = actionType === "check_out" ? "Clock Out" : "Clock In";

  if (showSuccess) {
    return (
      <div className="w-full p-4 flex flex-col items-center justify-center min-h-[80vh] text-center gap-6" role="status">
        <svg viewBox="0 0 96 96" className="w-24 h-24" aria-hidden="true">
          <circle cx="48" cy="54" r="40" fill="var(--mint-edge)" />
          <circle cx="48" cy="46" r="40" fill="var(--mint)" />
          <path d="M30 47l12 12 24-24" fill="none" stroke="var(--on-accent)" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <div className="space-y-2">
          <h2 className="font-heading text-[28px] leading-[34px] font-semibold text-ink">Absensi berhasil</h2>
          <p className="text-ink-muted max-w-[300px] mx-auto">
            Data presensi {actionText} Anda sudah tercatat di server Perum BULOG.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full p-4 pt-6 flex flex-col pb-32">
      {error && <Toast message={error} type="error" onClose={() => setError(null)} />}

      {/* Header */}
      <header className="flex items-start gap-3 pb-6">
        <Button variant="secondary" size="sm" className="ky-btn--icon shrink-0" onClick={onBack} aria-label="Kembali ke kamera">
          <ArrowLeft strokeWidth={2.5} />
        </Button>
        <div className="pt-1">
          <h1 className="font-heading text-[28px] leading-[34px] font-semibold text-ink">Konfirmasi absensi</h1>
          <p className="text-sm text-ink-muted mt-1">Langkah terakhir presensi</p>
        </div>
      </header>

      {/* Selfie */}
      <div className="flex flex-col items-center gap-3">
        <span className="ky-avatar ky-avatar--lg w-28 h-28">
          <img src={selfieBase64} alt="Selfie verifikasi" className="scale-x-[-1]" />
        </span>
        <Badge tone="primary">{actionText}</Badge>
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit(onSubmit)} className="mt-8 flex flex-col gap-5">
        <Select label="Lokasi kantor atau gudang" {...register("locationId")}>
          {locations.map((loc) => (
            <option key={loc.id} value={String(loc.id)}>
              {loc.name}
            </option>
          ))}
          <option value="manual">Input lokasi manual</option>
        </Select>

        {/* Manual location */}
        {selectedLocationId === "manual" && (
          <div className="ky-panel flex flex-col gap-4">
            <Input
              label="Koordinat GPS (lat,lng)"
              placeholder="Contoh: -2.641100,115.335046"
              help="Format: latitude,longitude tanpa spasi."
              error={errors.manualLatlng?.message}
              {...register("manualLatlng", {
                required:
                  selectedLocationId === "manual"
                    ? "Koordinat GPS wajib diisi"
                    : false,
                pattern: {
                  value: /^-?\d+\.\d+,-?\d+\.\d+$/,
                  message: "Format harus: latitude,longitude (tanpa spasi)",
                },
              })}
            />
            <Textarea
              label="Alamat detail"
              placeholder="Alamat lengkap lokasi"
              rows={3}
              error={errors.manualAddress?.message}
              {...register("manualAddress", {
                required:
                  selectedLocationId === "manual"
                    ? "Alamat detail wajib diisi"
                    : false,
              })}
            />
          </div>
        )}

        {/* Selected location details */}
        {selectedLocationId !== "manual" && selectedLocation && (
          <Card className="flex flex-col gap-4">
            <div className="flex gap-3">
              <Navigation className="w-5 h-5 text-primary shrink-0 mt-0.5" strokeWidth={2.5} aria-hidden="true" />
              <div>
                <span className="block text-sm text-ink-muted">Garis lintang dan bujur (GPS)</span>
                <span className="block font-mono font-bold text-ink">
                  {selectedLocation.latitude}, {selectedLocation.longitude}
                </span>
              </div>
            </div>
            <div className="flex gap-3 pt-4 border-t border-outline-soft">
              <MapPin className="w-5 h-5 text-primary shrink-0 mt-0.5" strokeWidth={2.5} aria-hidden="true" />
              <div>
                <span className="block text-sm text-ink-muted">Alamat presensi</span>
                <span className="block font-bold text-ink whitespace-pre-line">{selectedLocation.address}</span>
              </div>
            </div>
          </Card>
        )}
      </form>

      {/* Main action */}
      <div className="ky-actionbar">
        <Button
          block
          size="lg"
          onClick={handleSubmit(onSubmit)}
          isLoading={isLoading}
          leftIcon={<CheckCircle2 strokeWidth={2.5} />}
        >
          Konfirmasi kehadiran
        </Button>
      </div>
    </div>
  );
};

export default ConfirmView;
