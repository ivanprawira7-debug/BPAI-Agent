"use client";

import React, { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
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
import { AppleScrollShowcase } from "./AppleScrollShowcase";
import { LandingTrustFaq } from "./LandingTrustFaq";

const APPLE_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface CoreFeature {
  title: string;
  description: string;
  icon: React.ComponentType<{ size?: number; weight?: "regular" | "fill" | "bold" }>;
  highlighted: boolean;
}

const CORE_FEATURES: CoreFeature[] = [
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
  },
  {
    step: "02",
    title: "Review Struktur",
    description: "Periksa dan setujui tipe kolom serta relasi antar-sheet.",
  },
  {
    step: "03",
    title: "Atur AI Agent",
    description: "Tentukan jam buka, gaya bahasa, dan uji di Simulasi Chat.",
  },
  {
    step: "04",
    title: "Publikasikan Telegram",
    description: "Pasang token @BotFather dan aktifkan bot ke pelanggan.",
  },
];

interface UmkmCaseStudy {
  id: string;
  title: string;
  detail: string;
  caseTitle: string;
  caseSubtitle: string;
  tabs: Array<{ name: string; summary: string }>;
}

const UMKM_CASES: UmkmCaseStudy[] = [
  {
    id: "ps",
    title: "Rental PlayStation",
    detail: "Cek unit kosong dan catat durasi main.",
    caseTitle: "Studi Kasus: Rental PS Nusantara",
    caseSubtitle:
      "Tiga tab spreadsheet yang langsung dibaca oleh AI Agent untuk melayani booking pelanggan:",
    tabs: [
      {
        name: "Data_PS",
        summary: "Daftar unit PS4/PS5, tarif per jam, dan status tersedia",
      },
      {
        name: "Pelanggan",
        summary: "Nama penyewa, username Telegram, dan nomor HP",
      },
      {
        name: "Penyewaan",
        summary: "Jadwal jam sewa, durasi, kode booking, dan status aktif",
      },
    ],
  },
  {
    id: "lapangan",
    title: "Sewa Lapangan",
    detail: "Atur slot jam futsal atau badminton harian.",
    caseTitle: "Studi Kasus: Arena Futsal Merdeka",
    caseSubtitle:
      "Tiga tab spreadsheet yang dipakai untuk mengecek slot lapangan kosong dan mencatat jadwal tanding:",
    tabs: [
      {
        name: "Daftar_Lapangan",
        summary: "Kode lapangan vinyl/rumput, tarif per jam, dan status aktif",
      },
      {
        name: "Pelanggan",
        summary: "Nama koordinator tim, username Telegram, dan nomor HP",
      },
      {
        name: "Jadwal_Lapangan",
        summary: "Tanggal main, jam mulai, durasi, dan status konfirmasi",
      },
    ],
  },
  {
    id: "barber",
    title: "Barbershop & Salon",
    detail: "Jadwalkan antrean kursi dan kapster.",
    caseTitle: "Studi Kasus: Pangkas Rapi Nusantara",
    caseSubtitle:
      "Tiga tab spreadsheet yang membantu pelanggan memilih layanan dan slot waktu kapster:",
    tabs: [
      {
        name: "Layanan_Kapster",
        summary: "Daftar paket potong, estimasi durasi, dan tarif layanan",
      },
      {
        name: "Pelanggan",
        summary: "Nama pelanggan, catatan gaya rambut, dan nomor HP",
      },
      {
        name: "Janji_Temu",
        summary: "Pilihan kapster, jam kedatangan, dan status antrean",
      },
    ],
  },
  {
    id: "kamera",
    title: "Sewa Kamera & Alat",
    detail: "Pantau tanggal ambil dan kembali unit.",
    caseTitle: "Studi Kasus: Lensa Sewa Studio",
    caseSubtitle:
      "Tiga tab spreadsheet yang mencatat stok bodi kamera, lensa, serta jadwal pengambilan harian:",
    tabs: [
      {
        name: "Katalog_Alat",
        summary: "Kode bodi/lensa, tarif harian, stok tersedia, dan syarat jaminan",
      },
      {
        name: "Pelanggan",
        summary: "Nama penyewa, username Telegram, dan nomor HP aktif",
      },
      {
        name: "Peminjaman",
        summary: "Tanggal ambil, durasi hari, total biaya, dan status sewa",
      },
    ],
  },
];

function FeatureCard({
  feature,
  idx,
  reduced,
}: {
  feature: CoreFeature;
  idx: number;
  reduced: boolean | null;
}) {
  const Icon = feature.icon;
  const [spot, setSpot] = useState<{ x: number; y: number; visible: boolean }>({
    x: 0,
    y: 0,
    visible: false,
  });

  function handleMouseMove(e: React.MouseEvent<HTMLElement>) {
    if (reduced) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setSpot({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      visible: true,
    });
  }

  return (
    <motion.article
      initial={{ opacity: 0, y: reduced ? 0 : 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      whileHover={reduced ? undefined : { y: -4 }}
      transition={{
        duration: reduced ? 0 : 0.45,
        delay: reduced ? 0 : idx * 0.045,
        ease: APPLE_EASE,
      }}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setSpot((prev) => ({ ...prev, visible: false }))}
      className={cn(
        "group relative flex flex-col gap-5 overflow-hidden rounded-[14px] p-6 transition-colors duration-200",
        feature.highlighted
          ? "bg-[#0066D6] text-[#FFFFFF] shadow-[0_12px_28px_rgba(0,102,214,0.22)]"
          : "border border-[#E5E5EA] bg-[#FFFFFF] text-[#1D1D1F] hover:border-[#007AFF]/50 hover:shadow-[0_10px_28px_rgba(29,29,31,0.06)]"
      )}
    >
      {!reduced && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: spot.visible ? 1 : 0,
            background: feature.highlighted
              ? `radial-gradient(240px circle at ${spot.x}px ${spot.y}px, rgba(255,255,255,0.22), transparent 70%)`
              : `radial-gradient(240px circle at ${spot.x}px ${spot.y}px, rgba(0,122,255,0.10), transparent 70%)`,
          }}
        />
      )}

      <div
        aria-hidden="true"
        style={
          feature.highlighted
            ? { backgroundColor: "rgba(255, 255, 255, 0.18)" }
            : undefined
        }
        className={cn(
          "relative z-10 flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition-transform duration-200 group-hover:scale-110",
          feature.highlighted
            ? "text-[#FFFFFF]"
            : "bg-[#E8F2FF] text-[#0066D6]"
        )}
      >
        <Icon size={24} weight="regular" />
      </div>
      <div className="relative z-10 flex flex-col gap-1">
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
    </motion.article>
  );
}

export function LandingSections() {
  const reduced = useReducedMotion();
  const dur = (seconds: number) => (reduced ? 0 : seconds);
  const dist = (px: number) => (reduced ? 0 : px);

  const [activeStep, setActiveStep] = useState(0);
  const [activeCaseId, setActiveCaseId] = useState<string>("ps");

  const activeCase =
    UMKM_CASES.find((item) => item.id === activeCaseId) ?? UMKM_CASES[0];

  return (
    <>
      <section id="fitur" className="bg-[#F5F5F7] pb-16 pt-32 lg:pb-24 lg:pt-44">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-12 px-4 lg:px-6">
          <motion.div
            initial={{ opacity: 0, y: dist(16) }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: dur(0.5), ease: APPLE_EASE }}
            className="mx-auto flex max-w-[720px] flex-col gap-2 text-center"
          >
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
          </motion.div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CORE_FEATURES.map((feature, idx) => (
              <FeatureCard
                key={feature.title}
                feature={feature}
                idx={idx}
                reduced={reduced}
              />
            ))}
          </div>
        </div>
      </section>

      <AppleScrollShowcase />

      <section id="cara-kerja" className="bg-[#FFFFFF] py-16 lg:py-24">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-12 px-4 lg:px-6">
          <div className="relative">
            <motion.div
              aria-hidden="true"
              initial={{ scaleX: 0 }}
              whileInView={{ scaleX: 1 }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{ duration: dur(0.8), ease: APPLE_EASE }}
              style={{ transformOrigin: "left center" }}
              className="hidden lg:block h-px w-full bg-[#E5E5EA]"
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {FOUR_STEPS.map((item, idx) => {
                const isActive = activeStep === idx;
                return (
                  <motion.button
                    key={item.step}
                    type="button"
                    onMouseEnter={() => setActiveStep(idx)}
                    onFocus={() => setActiveStep(idx)}
                    onClick={() => setActiveStep(idx)}
                    initial={{ opacity: 0, y: dist(16) }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.25 }}
                    transition={{
                      duration: dur(0.45),
                      delay: dur(idx * 0.08),
                      ease: APPLE_EASE,
                    }}
                    className={cn(
                      "relative flex flex-col gap-2 rounded-b-[12px] border-t border-[#E5E5EA] px-2 pt-4 pb-3 text-left transition-colors lg:border-t-0",
                      isActive ? "bg-[#F5F5F7]/70" : "hover:bg-[#F5F5F7]/40"
                    )}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="step-active-bar"
                        transition={{
                          type: "spring",
                          stiffness: 420,
                          damping: 32,
                        }}
                        className="absolute inset-x-0 -top-[1px] h-[2.5px] rounded-full bg-[#007AFF]"
                      />
                    )}
                    <span
                      className={cn(
                        "font-mono text-xs font-medium transition-colors",
                        isActive ? "text-[#0066D6]" : "text-[#6E6E73]"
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
                  </motion.button>
                );
              })}
            </div>
          </div>

          <motion.div
            id="studi-kasus"
            initial={{ opacity: 0, y: dist(18) }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: dur(0.55), ease: APPLE_EASE }}
            className="grid grid-cols-1 gap-6 rounded-[16px] bg-[#F5F5F7] p-7 lg:grid-cols-2 lg:p-8"
          >
            <div className="flex flex-col gap-4">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeCase.id}
                  initial={{ opacity: 0, y: dist(8) }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: dist(-8) }}
                  transition={{ duration: dur(0.24), ease: APPLE_EASE }}
                  className="flex flex-col gap-4"
                >
                  <div className="flex flex-col gap-1">
                    <h3 className="text-lg font-semibold text-[#1D1D1F]">
                      {activeCase.caseTitle}
                    </h3>
                    <p className="text-[13px] text-[#6E6E73]">
                      {activeCase.caseSubtitle}
                    </p>
                  </div>

                  <div className="flex flex-col gap-2">
                    {activeCase.tabs.map((tab, tabIdx) => (
                      <motion.div
                        key={tab.name}
                        initial={{ opacity: 0, x: dist(-8) }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{
                          duration: dur(0.25),
                          delay: dur(tabIdx * 0.05),
                          ease: APPLE_EASE,
                        }}
                        className="flex items-center justify-between gap-3 rounded-[12px] border border-[#E5E5EA] bg-[#FFFFFF] px-4 py-3 transition-colors hover:border-[#007AFF]/50"
                      >
                        <code className="shrink-0 rounded-[6px] bg-[#E8F2FF] px-2 py-0.5 font-mono text-xs font-medium text-[#0066D6]">
                          {tab.name}
                        </code>
                        <span className="text-right text-[13px] text-[#6E6E73]">
                          {tab.summary}
                        </span>
                      </motion.div>
                    ))}
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <h3 className="text-lg font-semibold text-[#1D1D1F]">
                  Cocok untuk Usaha Berbasis Jadwal
                </h3>
                <p className="text-[13px] text-[#6E6E73]">
                  Klik jenis usaha di bawah untuk melihat contoh struktur 3 tab spreadsheet-nya:
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {UMKM_CASES.map((item) => {
                  const selected = item.id === activeCase.id;
                  return (
                    <motion.button
                      key={item.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setActiveCaseId(item.id)}
                      whileHover={reduced ? undefined : { y: -2 }}
                      whileTap={reduced ? undefined : { scale: 0.99 }}
                      transition={{ duration: dur(0.18), ease: APPLE_EASE }}
                      className={cn(
                        "relative flex min-h-[84px] flex-col gap-1 rounded-[12px] border p-4 text-left transition-colors",
                        selected
                          ? "border-[#007AFF] bg-[#FFFFFF] shadow-[0_6px_18px_rgba(0,122,255,0.10)]"
                          : "border-[#E5E5EA] bg-[#FFFFFF] hover:border-[#007AFF]/45"
                      )}
                    >
                      {selected && (
                        <motion.span
                          layoutId="umkm-active-card"
                          transition={{
                            type: "spring",
                            stiffness: 420,
                            damping: 32,
                          }}
                          className="pointer-events-none absolute inset-0 rounded-[12px] ring-1 ring-[#007AFF]"
                        />
                      )}
                      <span
                        className={cn(
                          "relative z-10 text-sm font-semibold transition-colors",
                          selected ? "text-[#0066D6]" : "text-[#1D1D1F]"
                        )}
                      >
                        {item.title}
                      </span>
                      <span className="relative z-10 text-[13px] text-[#6E6E73]">
                        {item.detail}
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <LandingTrustFaq />

      <section className="bg-[#FFFFFF] pt-16 pb-8 lg:pt-20">
        <motion.div
          initial={{ opacity: 0, y: dist(18) }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: dur(0.55), ease: APPLE_EASE }}
          className="mx-auto max-w-[1200px] px-4 lg:px-6"
        >
          <div className="relative flex flex-col items-center gap-5 overflow-hidden rounded-[18px] border-t-4 border-[#007AFF] bg-[#1D1D1F] p-8 text-center text-[#FFFFFF] sm:p-12">
            {!reduced && (
              <motion.div
                aria-hidden="true"
                animate={{ opacity: [0.35, 0.7, 0.35], scale: [1, 1.06, 1] }}
                transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
                className="pointer-events-none absolute -top-24 left-1/2 h-56 w-[460px] -translate-x-1/2 rounded-full"
                style={{
                  background:
                    "radial-gradient(ellipse at center, rgba(0,122,255,0.28) 0%, rgba(0,102,214,0.08) 55%, transparent 75%)",
                }}
              />
            )}

            <div className="relative z-10 flex max-w-[600px] flex-col gap-2">
              <h2 className="text-2xl font-semibold text-[#FFFFFF] sm:text-[28px] sm:leading-snug">
                Siap mencoba dengan spreadsheet usahamu?
              </h2>
              <p className="text-sm text-[#AAAAAA]">
                Buat profil bisnis, hubungkan Google Sheets, dan uji respons bot di Simulasi Chat.
              </p>
            </div>

            <div className="relative z-10 flex flex-wrap items-center justify-center gap-3">
              <motion.a
                href="/api/auth/google"
                whileHover={reduced ? undefined : { y: -2 }}
                whileTap={reduced ? undefined : { scale: 0.98 }}
                transition={{ duration: dur(0.16), ease: APPLE_EASE }}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-[10px] bg-[#FFFFFF] px-5 text-sm font-semibold text-[#1D1D1F] transition-colors hover:bg-[#E8F2FF]"
              >
                <span>Buat Akun Sekarang</span>
                <ArrowRight size={16} weight="bold" aria-hidden="true" />
              </motion.a>
              <motion.a
                href="/api/auth/google"
                whileHover={reduced ? undefined : { y: -2 }}
                whileTap={reduced ? undefined : { scale: 0.98 }}
                transition={{ duration: dur(0.16), ease: APPLE_EASE }}
                className="inline-flex h-12 items-center justify-center rounded-[10px] border border-[#AAAAAA]/40 px-5 text-sm font-semibold text-[#FFFFFF] transition-colors hover:bg-[#FFFFFF]/10"
              >
                Masuk ke Dashboard
              </motion.a>
            </div>
          </div>
        </motion.div>

        <footer className="mt-16 border-t border-[#E5E5EA] pt-8">
          <div className="mx-auto flex max-w-[1200px] flex-col items-center justify-between gap-3 px-4 sm:flex-row lg:px-6">
            <div className="flex items-center gap-3">
              <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] bg-[#1D1D1F]">
                <span className="h-2 w-2 rounded-[2px] border-2 border-[#FFFFFF]" />
              </span>
              <span className="text-sm font-semibold text-[#1D1D1F]">BPAI Agent</span>
              <span className="text-[13px] text-[#6E6E73]">© 2026 BPAI Agent</span>
            </div>

            <nav className="flex flex-wrap items-center gap-5" aria-label="Footer">
              <a href="#cara-kerja" className="text-[13px] font-medium text-[#6E6E73] transition-colors hover:text-[#1D1D1F]">Cara Kerja</a>
              <a href="#fitur" className="text-[13px] font-medium text-[#6E6E73] transition-colors hover:text-[#1D1D1F]">Fitur</a>
              <a href="/api/auth/google" className="text-[13px] font-medium text-[#6E6E73] transition-colors hover:text-[#1D1D1F]">Masuk</a>
              <a href="/api/auth/google" className="text-[13px] font-medium text-[#6E6E73] transition-colors hover:text-[#1D1D1F]">Daftar</a>
              <a href="/privacy" className="text-[13px] font-medium text-[#6E6E73] transition-colors hover:text-[#1D1D1F]">Kebijakan Privasi</a>
              <a href="/terms" className="text-[13px] font-medium text-[#6E6E73] transition-colors hover:text-[#1D1D1F]">Syarat Layanan</a>
            </nav>
          </div>
        </footer>
      </section>
    </>
  );
}
