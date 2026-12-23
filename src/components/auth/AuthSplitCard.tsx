"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Eye, EyeSlash, GoogleLogo, XCircle } from "@phosphor-icons/react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

interface AuthSplitCardProps {
  mode: "login" | "register";
}

export function AuthSplitCard({ mode }: AuthSplitCardProps) {
  const router = useRouter();
  const isRegister = mode === "register";

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{
    fullName?: string;
    email?: string;
    password?: string;
  }>({});

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: { fullName?: string; email?: string; password?: string } = {};

    if (isRegister && fullName.trim().length < 2) {
      nextErrors.fullName = "Masukkan nama lengkap minimal 2 karakter.";
    }
    if (!email.trim() || !email.includes("@")) {
      nextErrors.email = "Masukkan alamat email yang valid.";
    }
    if (password.length < 6) {
      nextErrors.password = "Kata sandi minimal 6 karakter.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    router.push(isRegister ? "/onboarding/business" : "/dashboard");
  }

  function handleGoogleAuth() {
    router.push(isRegister ? "/onboarding/business" : "/dashboard");
  }

  return (
    <div className="min-h-screen bg-[#F5F5F7] px-4 py-8 sm:px-6 sm:py-12 flex flex-col items-center justify-center">
      <div className="w-full max-w-[980px]">
        <div className="mb-4">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[10px] px-2 text-sm font-medium text-[#1D1D1F] hover:text-[#0066D6] transition-colors"
          >
            <ArrowLeft size={18} weight="bold" aria-hidden="true" />
            <span>Kembali ke Beranda</span>
          </Link>
        </div>

        <div className="grid grid-cols-1 overflow-hidden rounded-[24px] border border-[#E5E5EA] bg-[#FFFFFF] shadow-[0_12px_36px_rgba(29,29,31,0.06)] md:grid-cols-12">
          {/* Panel Kiri (46% -> ~5.5/12, pakai md:col-span-5 atau custom flex) */}
          <div className="p-[14px] md:col-span-5 lg:col-span-5">
            <div
              style={{
                backgroundImage:
                  "linear-gradient(155deg, #1D1D1F 0%, #0066D6 62%, #007AFF 100%)",
              }}
              className="flex h-full min-h-[240px] flex-col justify-between rounded-[18px] p-6 text-[#FFFFFF] md:min-h-[540px] md:p-7"
            >
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-[#FFFFFF] text-xs font-bold tracking-tight text-[#1D1D1F]"
                >
                  BP
                </span>
                <span className="text-sm font-bold tracking-tight text-[#FFFFFF]">
                  BPAI Agent
                </span>
              </div>

              <div className="mt-10 md:mt-0">
                <p className="font-mono text-xs font-semibold tracking-wider text-[#E8F2FF] uppercase">
                  Otomatisasi UMKM
                </p>
                <h2 className="mt-2.5 text-2xl font-bold leading-snug tracking-tight text-[#FFFFFF]">
                  Kelola bot booking Telegram langsung dari Google Sheets.
                </h2>
                <p className="mt-3 text-xs leading-relaxed text-[#E8F2FF]/85">
                  Cocok untuk rental konsol, sewa lapangan, barbershop, hingga penyewaan alat operasional.
                </p>
              </div>
            </div>
          </div>

          {/* Panel Kanan (54% -> md:col-span-7) */}
          <div className="flex flex-col justify-center px-6 py-8 sm:px-10 md:col-span-7 md:py-12">
            <div className="mx-auto w-full max-w-md">
              <h1 className="text-2xl font-bold tracking-tight text-[#1D1D1F]">
                {isRegister ? "Buat Akun BPAI Agent" : "Masuk ke BPAI Agent"}
              </h1>
              <p className="mt-1.5 text-sm text-[#6E6E73]">
                {isRegister
                  ? "Mulai hubungkan Google Sheets usaha Anda ke bot Telegram."
                  : "Lanjutkan pengelolaan bot booking dan spreadsheet usaha Anda."}
              </p>

              <form onSubmit={handleSubmit} noValidate className="mt-6 flex flex-col gap-4">
                {isRegister && (
                  <Input
                    id="auth-fullname"
                    label="Nama Lengkap"
                    type="text"
                    autoComplete="name"
                    placeholder="Contoh: Raka Pratama"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    error={errors.fullName}
                    required
                  />
                )}

                <Input
                  id="auth-email"
                  label="Alamat Email"
                  type="email"
                  autoComplete="email"
                  placeholder="nama@usahaanda.id"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  error={errors.email}
                  required
                />

                {/* Input Kata Sandi dengan toggle lihat/sembunyikan */}
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="auth-password"
                    className="inline-flex items-center gap-1 text-sm font-medium text-[#1D1D1F]"
                  >
                    <span>Kata Sandi</span>
                    <span className="text-[#C81E1E]" aria-hidden="true">
                      *
                    </span>
                  </label>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete={isRegister ? "new-password" : "current-password"}
                      placeholder="Minimal 6 karakter"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      aria-invalid={Boolean(errors.password) || undefined}
                      aria-describedby={errors.password ? "auth-password-error" : undefined}
                      className={`min-h-[44px] w-full rounded-[10px] border bg-[#FFFFFF] pl-3.5 pr-12 py-2.5 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] transition-colors ${
                        errors.password
                          ? "border-[#C81E1E]"
                          : "border-[#8E8E93] hover:border-[#1D1D1F]"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "Sembunyikan kata sandi" : "Lihat kata sandi"}
                      className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-[8px] text-[#6E6E73] hover:bg-[#F5F5F7] hover:text-[#1D1D1F]"
                    >
                      {showPassword ? (
                        <EyeSlash size={18} weight="regular" aria-hidden="true" />
                      ) : (
                        <Eye size={18} weight="regular" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {errors.password && (
                    <p
                      id="auth-password-error"
                      role="alert"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C81E1E]"
                    >
                      <XCircle size={15} weight="fill" aria-hidden="true" className="shrink-0" />
                      <span>{errors.password}</span>
                    </p>
                  )}
                </div>

                <Button type="submit" variant="primary" fullWidth className="mt-1">
                  {isRegister ? "Buat Akun Baru" : "Masuk ke Dashboard"}
                </Button>
              </form>

              <div className="my-5 flex items-center gap-3">
                <span className="h-px flex-1 bg-[#E5E5EA]" aria-hidden="true" />
                <span className="text-xs font-medium text-[#6E6E73]">atau</span>
                <span className="h-px flex-1 bg-[#E5E5EA]" aria-hidden="true" />
              </div>

              <Button
                type="button"
                variant="secondary"
                fullWidth
                onClick={handleGoogleAuth}
                leftIcon={<GoogleLogo size={18} weight="bold" />}
              >
                Lanjutkan dengan Google
              </Button>

              <p className="mt-6 text-center text-sm text-[#6E6E73]">
                {isRegister ? (
                  <>
                    Sudah punya akun?{" "}
                    <Link
                      href="/login"
                      className="font-semibold text-[#0066D6] hover:underline"
                    >
                      Masuk di sini
                    </Link>
                  </>
                ) : (
                  <>
                    Belum punya akun?{" "}
                    <Link
                      href="/register"
                      className="font-semibold text-[#0066D6] hover:underline"
                    >
                      Buat Akun Baru
                    </Link>
                  </>
                )}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}