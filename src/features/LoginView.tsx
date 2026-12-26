import React, { useState } from "react";
import { useForm } from "react-hook-form";
import { KeyRound, QrCode, LogIn, User, Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import Card from "@/components/UI/Card";
import Input from "@/components/UI/Input";
import Button from "@/components/UI/Button";
import { Alert } from "@/components/UI/Kenyal";
import { LogoMark } from "@/components/UI/Logo";
import QrScanner from "@/components/QrScanner";
import { useAuth } from "@/hooks/useAuth";

interface LoginFormInput {
  token: string;
}

interface SsoFormInput {
  username: string;
  password: string;
}

export const LoginView: React.FC = () => {
  const router = useRouter();
  const { loginWithQr, loginWithSso, loginWithToken, isLoading, error, setError } = useAuth();
  const [showScanner, setShowScanner] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [showSso, setShowSso] = useState(false);

  const {
    register: registerManual,
    handleSubmit: handleManualSubmit,
    formState: { errors: manualErrors },
  } = useForm<LoginFormInput>();

  const {
    register: registerSso,
    handleSubmit: handleSsoSubmit,
    formState: { errors: ssoErrors },
  } = useForm<SsoFormInput>();

  const onManualSubmit = async (data: LoginFormInput) => {
    const success = await loginWithToken(data.token);
    if (success) {
      router.replace("/");
    }
  };

  const onSsoSubmit = async (data: SsoFormInput) => {
    const success = await loginWithSso(data.username, data.password);
    if (success) {
      router.replace("/");
    }
  };

  const handleQrScanSuccess = async (qrcode: string) => {
    setShowScanner(false);
    const success = await loginWithQr(qrcode);
    if (success) {
      router.replace("/");
    }
  };

  return (
    <div className="w-full p-4 flex flex-col justify-center min-h-[90vh] gap-8">
      {/* Brand */}
      <div className="flex flex-col items-center text-center gap-4">
        <LogoMark className="w-24 h-24" />
        <div>
          <h1 className="font-heading text-[40px] leading-[46px] font-semibold text-ink">BULOG</h1>
          <p className="text-ink-muted">Absensi Perum BULOG</p>
        </div>
      </div>

      {showScanner ? (
        <QrScanner onScanSuccess={handleQrScanSuccess} onCancel={() => setShowScanner(false)} />
      ) : (
        <Card hero className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h2 className="font-heading text-[28px] leading-[34px] font-semibold text-ink">
              {showSso ? 'Masuk dengan SSO' : showManual ? 'Masuk dengan token' : 'Selamat datang'}
            </h2>
            <p className="text-ink-muted">
              {showSso
                ? 'Gunakan NIK dan password SSO Bulog Anda.'
                : showManual
                  ? 'Tempel token absensi aktif Anda.'
                  : 'Masuk dengan akun SSO Bulog, pindai kode QR, atau pakai token autentikasi.'}
            </p>
          </div>

          {error && (
            <Alert tone="danger" title="Gagal masuk">
              <span className="text-sm">{error}</span>
            </Alert>
          )}

          {/* Login options */}
          {!showManual && !showSso && (
            <div className="flex flex-col gap-2">
              <Button
                block
                size="lg"
                onClick={() => {
                  setError(null);
                  setShowScanner(true);
                }}
                leftIcon={<QrCode strokeWidth={2.5} />}
              >
                Pindai QR login
              </Button>

              <Button
                variant="secondary"
                block
                onClick={() => {
                  setError(null);
                  setShowSso(true);
                }}
                leftIcon={<User strokeWidth={2.5} />}
              >
                Masuk dengan SSO Bulog
              </Button>

              <Button
                variant="secondary"
                block
                onClick={() => {
                  setError(null);
                  setShowManual(true);
                }}
                leftIcon={<KeyRound strokeWidth={2.5} />}
              >
                Masukkan token manual
              </Button>
            </div>
          )}

          {/* SSO LOGIN FORM */}
          {showSso && (
            <form onSubmit={handleSsoSubmit(onSsoSubmit)} className="flex flex-col gap-4">
              <Input
                label="Username / NIK"
                placeholder="Contoh: 0326056"
                autoComplete="username"
                leftIcon={<User strokeWidth={2.5} />}
                error={ssoErrors.username?.message}
                disabled={isLoading}
                {...registerSso("username", { required: "Username/NIK wajib diisi" })}
              />

              <Input
                label="Password SSO"
                type="password"
                autoComplete="current-password"
                placeholder="Password SSO Anda"
                leftIcon={<Lock strokeWidth={2.5} />}
                error={ssoErrors.password?.message}
                disabled={isLoading}
                {...registerSso("password", { required: "Password SSO wajib diisi" })}
              />

              <div className="flex gap-3 pt-2">
                <Button
                  variant="secondary"
                  className="flex-1"
                  onClick={() => {
                    setError(null);
                    setShowSso(false);
                  }}
                  disabled={isLoading}
                >
                  Batal
                </Button>
                <Button type="submit" className="flex-1" isLoading={isLoading} leftIcon={<LogIn strokeWidth={2.5} />}>
                  Masuk
                </Button>
              </div>
            </form>
          )}

          {/* MANUAL TOKEN FORM */}
          {showManual && (
            <form onSubmit={handleManualSubmit(onManualSubmit)} className="flex flex-col gap-4">
              <Input
                label="Token aktif"
                placeholder="Token absensi Anda"
                leftIcon={<KeyRound strokeWidth={2.5} />}
                error={manualErrors.token?.message}
                disabled={isLoading}
                {...registerManual("token", { required: "Token wajib diisi" })}
              />

              <div className="flex gap-3 pt-2">
                <Button
                  variant="secondary"
                  className="flex-1"
                  onClick={() => {
                    setError(null);
                    setShowManual(false);
                  }}
                  disabled={isLoading}
                >
                  Batal
                </Button>
                <Button type="submit" className="flex-1" isLoading={isLoading} leftIcon={<LogIn strokeWidth={2.5} />}>
                  Kirim
                </Button>
              </div>
            </form>
          )}
        </Card>
      )}
    </div>
  );
};

export default LoginView;
