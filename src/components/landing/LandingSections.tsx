"use client";

import React from "react";
import {
  ChatCircleDots,
  CheckCircle,
  Columns,
  Key,
  PaperPlaneTilt,
  ShieldCheck,
  SlidersHorizontal,
  Table,
} from "@phosphor-icons/react";
import { cn } from "@/lib/cn";

const CORE_FEATURES = [
  {
    title: "Koneksi Google Sheets OAuth",
    description:
      "Pilih file spreadsheet yang sudah ada atau salin template Rental PS langsung ke Google Drive.",
    icon: Table,
    highlighted: true,
  },
  {
    title: "Deteksi Struktur Otomatis",
    description:
      "Membaca nama tab, tipe kolom, dan relasi antar-tabel seperti unit_id secara otomatis.",
    icon: Columns,
    highlighted: false,
  },
  {
    title: "Persetujuan Pemetaan Kolom",
    description:
      "Pemilik usaha memeriksa dan menyetujui struktur data sebelum bot diizinkan bekerja.",
    icon: CheckCircle,
    highlighted: false,
  },
  {
    title: "Aturan & Gaya Bahasa Bot",
    description:
      "Atur jam operasional, syarat booking, serta nada bicara ramah, formal, atau singkat.",
    icon: SlidersHorizontal,
    highlighted: false,
  },
  {
    title: "Simulasi Chat Real-Time",
    description:
      "Uji percakapan pelanggan dan pantau baris baru Google Sheets sebelum publikasi.",
    icon: ChatCircleDots,
    highlighted: false,
  },
  {
    title: "Integrasi Telegram @BotFather",
    description:
      "Tempel token bot, verifikasi webhook secara otomatis, dan aktifkan dalam satu klik.",
    icon: PaperPlaneTilt,
    highlighted: false,
  },
  {
    title: "API Keys Terpisah",
    description:
      "Buat dan cabut token biz_live untuk menghubungkan AI Agent ke aplikasi tambahan.",
    icon: Key,
    highlighted: false,
  },
  {
    title: "Data Asli Tetap Aman",
    description:
      "Uji coba berjalan terpisah dan file spreadsheet aslimu tetap berada di Google Drive.",
    icon: ShieldCheck,
    highlighted: false,
  },
];

const FOUR_STEPS = [
  {
    step: "01",
    title: "Hubungkan Sheets",
    description: "Sambungkan file Google Sheets usahamu lewat izin OAuth resmi.",
    active: true,
  },
  {
    step: "02",
    title: "Review Struktur",
    description: "Periksa dan setujui tipe kolom serta relasi antar-sheet.",
    active: false,
  },
  {
    step: "03",
    title: "Atur AI Agent",
    description: "Tentukan jam buka, gaya bahasa, dan uji di Simulasi Chat.",
    active: false,
  },
  {
    step: "04",
    title: "Publikasikan Telegram",
    description: "Pasang token @BotFather dan aktifkan bot ke pelanggan.",
    active: false,
  },
];

const UMKM_FITS = [
  {
    title: "Rental PlayStation",
    detail: "Cek unit kosong dan catat durasi main.",
  },
  {
    title: "Sewa Lapangan",
    detail: "Atur slot jam futsal atau badminton harian.",
  },
  {
    title: "Barbershop & Salon",
    detail: "Jadwalkan antrean kursi dan kapster.",
  },
  {
    title: "Sewa Kamera & Alat",
    detail: "Pantau tanggal ambil dan kembali unit.",
  },
];

export function LandingSections() {
  return (
    <>
      {/* 2. Section Fitur Inti (#F5F5F7 Apple Off-White Backdrop) */}
      <section id="fitur" className="bg-[#F5F5F7] pb-16 pt-32 lg:pb-24 lg:pt-44">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-12 px-4 lg:px-6">
          <div className="mx-auto flex max-w-[720px] flex-col gap-2 text-center">
            <p className="font-mono text-xs font-medium uppercase tracking-widest text-[#0066D6]">
              FITUR INTI BPAI AGENT
            </p>
            <h2 className="text-2xl text-[#1D1D1F] sm:text-3xl lg:text-[36px] lg:leading-tight">
              <span className="block font-semibold text-[#1D1D1F]">
                Semua alat untuk menjalankan
              </span>
              <span className="block">
                <span className="font-semibold text-[#0066D6]">bot otomatis </span>
                <span className="font-normal text-[#6E6E73]">dari spreadsheet.</span>
              </span>
            </h2>
            <p className="mt-1 text-sm text-[#6E6E73]">
              Dirancang khusus untuk alur kerja harian UMKM berbasis jadwal dan inventaris.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CORE_FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <article
                  key={feature.title}
                  className={cn(
                    "flex flex-col gap-5 rounded-[14px] p-6",
                    feature.highlighted
                      ? "bg-[#0066D6] text-[#FFFFFF]"
                      : "border border-[#E5E5EA] bg-[#FFFFFF] text-[#1D1D1F]"
                  )}
                >
                  <div
                    aria-hidden="true"
                    style={
                      feature.highlighted
                        ? { backgroundColor: "rgba(255, 255, 255, 0.18)" }
                        : undefined
                    }
                    className={cn(
                      "flex h-12 w-12 shrink-0 items-center justify-center rounded-full",
                      feature.highlighted
                        ? "text-[#FFFFFF]"
                        : "bg-[#E8F2FF] text-[#0066D6]"
                    )}
                  >
                    <Icon size={24} weight="regular" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <h3 className="text-base font-semibold tracking-tight">
                      {feature.title}
                    </h3>
                    <p
                      className={cn(
                        "text-[13px] leading-relaxed",
                        feature.highlighted ? "text-[#E8F2FF]" : "text-[#6E6E73]"
                      )}
                    >
                      {feature.description}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Section Alur Kerja & Studi Kasus (#FFFFFF) */}
      <section id="cara-kerja" className="bg-[#FFFFFF] py-16 lg:py-24">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-12 px-4 lg:px-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FOUR_STEPS.map((item) => (
              <div
                key={item.step}
                className={cn(
                  "flex flex-col gap-2 pt-4",
                  item.active
                    ? "border-t-2 border-[#007AFF]"
                    : "border-t border-[#E5E5EA]"
                )}
              >
                <span
                  className={cn(
                    "font-mono text-xs font-medium",
                    item.active ? "text-[#0066D6]" : "text-[#6E6E73]"
                  )}
                >
                  {item.step}
                </span>
                <h3 className="text-base font-semibold text-[#1D1D1F]">
                  {item.title}
                </h3>
                <p className="text-[13px] leading-relaxed text-[#6E6E73]">
                  {item.description}
                </p>
              </div>
            ))}
          </div>

          <div
            id="studi-kasus"
            className="grid grid-cols-1 gap-6 rounded-[16px] bg-[#F5F5F7] p-7 lg:grid-cols-2 lg:p-8"
          >
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <h3 className="text-lg font-semibold text-[#1D1D1F]">
                  Studi Kasus: Rental PS Nusantara
                </h3>
                <p className="text-[13px] text-[#6E6E73]">
                  Tiga tab spreadsheet yang langsung dibaca oleh AI Agent untuk melayani booking pelanggan:
                </p>
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-3 rounded-[12px] border border-[#E5E5EA] bg-[#FFFFFF] px-4 py-3">
                  <code className="font-mono text-xs font-medium text-[#1D1D1F]">
                    Data_PS
                  </code>
                  <span className="text-[13px] text-[#6E6E73]">
                    Daftar unit PS4/PS5, tarif per jam, dan status tersedia
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 rounded-[12px] border border-[#E5E5EA] bg-[#FFFFFF] px-4 py-3">
                  <code className="font-mono text-xs font-medium text-[#1D1D1F]">
                    Pelanggan
                  </code>
                  <span className="text-[13px] text-[#6E6E73]">
                    Nama penyewa, username Telegram, dan nomor HP
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 rounded-[12px] border border-[#E5E5EA] bg-[#FFFFFF] px-4 py-3">
                  <code className="font-mono text-xs font-medium text-[#1D1D1F]">
                    Penyewaan
                  </code>
                  <span className="text-[13px] text-[#6E6E73]">
                    Jadwal jam sewa, durasi, kode booking, dan status aktif
                  </span>
                </div>
              </div>
            </div>

            <div id="kontrol-data" className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <h3 className="text-lg font-semibold text-[#1D1D1F]">
                  Cocok untuk Usaha Berbasis Jadwal
                </h3>
                <p className="text-[13px] text-[#6E6E73]">
                  Struktur yang sama dapat dipakai oleh berbagai UMKM di Indonesia tanpa ubah cara kerja tim:
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {UMKM_FITS.map((item) => (
                  <div
                    key={item.title}
                    className="flex flex-col gap-1 rounded-[12px] border border-[#E5E5EA] bg-[#FFFFFF] p-4"
                  >
                    <span className="text-sm font-semibold text-[#1D1D1F]">
                      {item.title}
                    </span>
                    <span className="text-[13px] text-[#6E6E73]">
                      {item.detail}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Closing CTA Band & Minimal Footer (#FFFFFF) */}
      <section className="bg-[#FFFFFF] pb-8">
        <div className="mx-auto max-w-[1200px] px-4 lg:px-6">
          <div className="flex flex-col items-center gap-5 rounded-[18px] border-t-4 border-[#007AFF] bg-[#1D1D1F] p-8 text-center text-[#FFFFFF] sm:p-12">
            <div className="flex max-w-[600px] flex-col gap-2">
              <h2 className="text-2xl font-semibold text-[#FFFFFF] sm:text-[28px] sm:leading-snug">
                Siap mencoba dengan spreadsheet usahamu?
              </h2>
              <p className="text-sm text-[#AAAAAA]">
                Buat profil bisnis, hubungkan Google Sheets, dan uji respons bot di Simulasi Chat.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <a
                href="/api/auth/google"
                className="inline-flex h-12 items-center justify-center rounded-[10px] bg-[#FFFFFF] px-5 text-sm font-semibold text-[#1D1D1F] transition-colors hover:bg-[#E8F2FF]"
              >
                Buat Akun Sekarang
              </a>
              <a
                href="/api/auth/google"
                className="inline-flex h-12 items-center justify-center rounded-[10px] border border-[#AAAAAA]/40 px-5 text-sm font-semibold text-[#FFFFFF] transition-colors hover:bg-[#FFFFFF]/10"
              >
                Masuk ke Dashboard
              </a>
            </div>
          </div>
        </div>

        <footer className="mt-16 border-t border-[#E5E5EA] pt-8">
          <div className="mx-auto flex max-w-[1200px] flex-col items-center justify-between gap-3 px-4 sm:flex-row lg:px-6">
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] bg-[#1D1D1F]"
              >
                <span className="h-2 w-2 rounded-[2px] border-2 border-[#FFFFFF]" />
              </span>
              <span className="text-sm font-semibold text-[#1D1D1F]">
                BPAI Agent
              </span>
              <span className="text-[13px] text-[#6E6E73]">
                © 2026 BPAI Agent
              </span>
            </div>

            <nav
              className="flex flex-wrap items-center gap-5"
              aria-label="Footer"
            >
              <a
                href="#cara-kerja"
                className="text-[13px] font-medium text-[#6E6E73] hover:text-[#1D1D1F]"
              >
                Cara Kerja
              </a>
              <a
                href="#fitur"
                className="text-[13px] font-medium text-[#6E6E73] hover:text-[#1D1D1F]"
              >
                Fitur
              </a>
              <a
                href="/api/auth/google"
                className="text-[13px] font-medium text-[#6E6E73] hover:text-[#1D1D1F]"
              >
                Masuk
              </a>
              <a
                href="/api/auth/google"
                className="text-[13px] font-medium text-[#6E6E73] hover:text-[#1D1D1F]"
              >
                Daftar
              </a>
              <a
                href="/privacy"
                className="text-[13px] font-medium text-[#6E6E73] hover:text-[#1D1D1F]"
              >
                Kebijakan Privasi
              </a>
              <a
                href="/terms"
                className="text-[13px] font-medium text-[#6E6E73] hover:text-[#1D1D1F]"
              >
                Syarat Layanan
              </a>
            </nav>
          </div>
        </footer>
      </section>
    </>
  );
}