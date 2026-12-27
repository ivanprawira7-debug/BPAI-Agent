"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, GoogleLogo, XCircle } from "@phosphor-icons/react";
import { Button } from "@/components/ui/Button";

interface AuthSplitCardProps {
  mode: "login" | "register";
  error?: string;
}

export function AuthSplitCard({ mode, error }: AuthSplitCardProps) {
  const isRegister = mode === "register";
  const [pending, setPending] = useState(false);

  useEffect(() => {
    // Aktifkan kembali tombol bila pengguna kembali dari halaman pemilihan akun.
    const onShow = () => setPending(false);
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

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
              className="flex h-full min-h-[240px] flex-col justify-between rounded-[18px] p-6 text-[#FFFFFF] md:min-h-[420px] md:p-7"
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
              <p className="mt-2 text-sm leading-relaxed text-[#6E6E73]">
                {isRegister
                  ? "Gunakan akun Google Anda, lalu lengkapi profil usaha."
                  : "Gunakan akun Google pemilik usaha untuk membuka dashboard."}
              </p>
              {error && (
                <p role="alert" className="mt-5 flex items-start gap-2 rounded-xl bg-[#FFF1F0] p-3 text-sm text-[#B42318]">
                  <XCircle size={18} weight="fill" className="mt-0.5 shrink-0" />
                  {error}
                </p>
              )}
              <form action="/api/auth/google" method="get" className="mt-7" onSubmit={() => setPending(true)}>
                <Button type="submit" variant="secondary" fullWidth loading={pending}
                  leftIcon={<GoogleLogo size={20} weight="bold" className="text-[#0066D6]" />}>
                  {pending ? "Membuka Google…" : "Lanjutkan dengan Google"}
                </Button>
              </form>
              <p className="mt-5 text-sm leading-relaxed text-[#6E6E73]">
                Akun baru dibuat otomatis saat pertama kali masuk.
                Akses Google Sheets diminta terpisah setelah profil usaha selesai.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
