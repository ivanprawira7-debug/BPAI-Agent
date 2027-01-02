"use client";

import React, { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  CaretDown,
  CheckCircle,
  LockSimple,
  ShieldCheck,
  XCircle,
} from "@phosphor-icons/react";
import { cn } from "@/lib/cn";

const APPLE_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
const SPRING_SNAPPY = { type: "spring" as const, stiffness: 420, damping: 32 };

type CompareMode = "manual" | "bpai";

const COMPARE_ITEMS: Record<
  CompareMode,
  Array<{ step: string; title: string; detail: string }>
> = {
  manual: [
    {
      step: "01",
      title: "Balas chat pelanggan satu per satu",
      detail: "Admin harus membuka chat Telegram sambil mengecek file spreadsheet secara manual di jam sibuk.",
    },
    {
      step: "02",
      title: "Rawan jadwal bentrok atau lupa catat",
      detail: "Saat dua pelanggan memesan jam yang sama, status unit sering terlambat diperbarui di tabel.",
    },
    {
      step: "03",
      title: "Jam tutup berarti pesan menunggu esok hari",
      detail: "Pelanggan yang menanyakan slot di luar jam operasional harus menunggu balasan manual.",
    },
  ],
  bpai: [
    {
      step: "01",
      title: "Bot membaca stok langsung dari Google Sheets",
      detail: "Setiap pertanyaan ketersediaan langsung dicek ke tab inventaris yang sudah kamu setujui.",
    },
    {
      step: "02",
      title: "Booking tercatat rapi ke tab transaksi",
      detail: "Setelah nama, nomor HP, dan jadwal lengkap, bot otomatis menambahkan baris booking baru.",
    },
    {
      step: "03",
      title: "Data tetap di spreadsheet yang biasa kamu pakai",
      detail: "Tim kasir tetap memantau Google Sheets yang sama tanpa perlu pindah ke aplikasi rumit.",
    },
  ],
};

const DATA_GUARANTEES = [
  {
    icon: ShieldCheck,
    title: "File asli tetap di Google Drive kamu",
    detail: "BPAI Agent hanya mengakses file spreadsheet yang kamu pilih lewat izin resmi Google OAuth.",
  },
  {
    icon: CheckCircle,
    title: "Bot hanya bekerja setelah struktur disetujui",
    detail: "Sebelum bot membaca atau menulis baris, kamu memeriksa dan menyetujui pemetaan setiap kolom.",
  },
  {
    icon: LockSimple,
    title: "Akses bisa dicabut kapan saja",
    detail: "Koneksi Google Sheets maupun token bot Telegram dapat diputuskan langsung dari halaman Pengaturan.",
  },
];

const FAQ_ITEMS = [
  {
    id: "faq-1",
    question: "Apakah saya harus mengubah format Google Sheets yang sudah ada?",
    answer:
      "Tidak wajib. Kamu bisa menghubungkan spreadsheet yang sudah kamu pakai sehari-hari, lalu memeriksa hasil deteksi kolom di halaman Struktur Data sebelum menyetujuinya. Jika belum punya file, tersedia juga template siap pakai.",
  },
  {
    id: "faq-2",
    question: "Apakah uji coba di Simulasi Chat mengubah data asli pelanggan?",
    answer:
      "Mode uji coba dirancang agar kamu bisa mengecek alur jawaban bot dan pemetaan tool sebelum bot dipublikasikan ke pelanggan melalui Telegram.",
  },
  {
    id: "faq-3",
    question: "Bagaimana cara menghubungkan bot Telegram usaha saya?",
    answer:
      "Buat bot baru melalui @BotFather di Telegram untuk mendapatkan token bot, tempel token tersebut di halaman Telegram Bot pada BPAI Agent, lalu klik verifikasi agar webhook terpasang otomatis.",
  },
  {
    id: "faq-4",
    question: "Jenis UMKM apa saja yang cocok memakai BPAI Agent?",
    answer:
      "Cocok untuk usaha berbasis jadwal, slot waktu, atau penyewaan unit seperti Rental PlayStation, Sewa Lapangan Futsal/Badminton, Barbershop & Salon, Sewa Kamera & Alat, serta usaha jasa lainnya.",
  },
];

export function LandingTrustFaq() {
  const reduced = useReducedMotion();
  const [compareMode, setCompareMode] = useState<CompareMode>("bpai");
  const [openFaqId, setOpenFaqId] = useState<string>("faq-1");

  const dur = (seconds: number) => (reduced ? 0 : seconds);
  const dist = (px: number) => (reduced ? 0 : px);

  return (
    <>
      {/* 1. Perbandingan Alur Kerja: Cara Manual vs Dengan BPAI Agent */}
      <section className="bg-[#FFFFFF] pb-16 lg:pb-24">
        <div className="mx-auto max-w-[1200px] px-4 lg:px-6">
          <motion.div
            initial={{ opacity: 0, y: dist(16) }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: dur(0.5), ease: APPLE_EASE }}
            className="rounded-[16px] border border-[#E5E5EA] bg-[#FFFFFF] p-6 sm:p-8"
          >
            <div className="flex flex-col items-start justify-between gap-4 border-b border-[#E5E5EA] pb-6 md:flex-row md:items-center">
              <div className="flex flex-col gap-1">
                <p className="font-mono text-xs font-medium uppercase tracking-widest text-[#0066D6]">
                  PERBANDINGAN ALUR KERJA
                </p>
                <h2 className="text-xl font-semibold text-[#1D1D1F] sm:text-2xl">
                  Bedanya mengelola booking harian
                </h2>
              </div>

              <div
                role="tablist"
                aria-label="Pilih mode perbandingan alur kerja"
                className="inline-flex rounded-[12px] border border-[#E5E5EA] bg-[#F5F5F7] p-1"
              >
                {(
                  [
                    { id: "manual", label: "Cara Manual" },
                    { id: "bpai", label: "Dengan BPAI Agent" },
                  ] as const
                ).map((tab) => {
                  const active = compareMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setCompareMode(tab.id)}
                      className={cn(
                        "relative min-h-[40px] rounded-[9px] px-4 text-[13px] font-semibold transition-colors",
                        active
                          ? "text-[#1D1D1F]"
                          : "text-[#6E6E73] hover:text-[#1D1D1F]"
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="compare-mode-pill"
                          transition={SPRING_SNAPPY}
                          className="absolute inset-0 rounded-[9px] bg-[#FFFFFF] shadow-[0_2px_8px_rgba(29,29,31,0.08)]"
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-6">
              <AnimatePresence mode="wait">
                <motion.div
                  key={compareMode}
                  initial={{ opacity: 0, y: dist(8) }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: dist(-8) }}
                  transition={{ duration: dur(0.24), ease: APPLE_EASE }}
                  className="grid grid-cols-1 gap-4 md:grid-cols-3"
                >
                  {COMPARE_ITEMS[compareMode].map((item) => (
                    <div
                      key={item.step}
                      className={cn(
                        "flex flex-col gap-2.5 rounded-[14px] border p-5 transition-colors",
                        compareMode === "bpai"
                          ? "border-[#007AFF]/30 bg-[#F5F9FF]"
                          : "border-[#E5E5EA] bg-[#F5F5F7]/70"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={cn(
                            "font-mono text-xs font-medium",
                            compareMode === "bpai" ? "text-[#0066D6]" : "text-[#6E6E73]"
                          )}
                        >
                          {item.step}
                        </span>
                        {compareMode === "bpai" ? (
                          <CheckCircle size={18} weight="fill" aria-hidden="true" className="text-[#1B7A32]" />
                        ) : (
                          <XCircle size={18} weight="regular" aria-hidden="true" className="text-[#6E6E73]" />
                        )}
                      </div>
                      <h3 className="text-[15px] font-semibold text-[#1D1D1F]">
                        {item.title}
                      </h3>
                      <p className="text-[13px] leading-relaxed text-[#6E6E73]">
                        {item.detail}
                      </p>
                    </div>
                  ))}
                </motion.div>
              </AnimatePresence>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 2. Seksi Kontrol Data & FAQ Accordion (#kontrol-data) */}
      <section id="kontrol-data" className="bg-[#F5F5F7] py-16 lg:py-24">
        <div className="mx-auto grid max-w-[1200px] grid-cols-1 gap-10 px-4 lg:grid-cols-[0.95fr_1.05fr] lg:px-6">
          {/* Kiri: Prinsip Kontrol Data */}
          <motion.div
            initial={{ opacity: 0, y: dist(16) }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: dur(0.5), ease: APPLE_EASE }}
            className="flex flex-col gap-6"
          >
            <div className="flex flex-col gap-2">
              <p className="font-mono text-xs font-medium uppercase tracking-widest text-[#0066D6]">
                KONTROL DATA & KEAMANAN
              </p>
              <h2 className="text-2xl font-semibold text-[#1D1D1F] sm:text-3xl">
                Kendali penuh atas spreadsheet usahamu.
              </h2>
              <p className="text-sm leading-relaxed text-[#6E6E73]">
                Setiap izin akses Google Sheets dan perilaku bot Telegram transparan dan bisa diatur langsung oleh pemilik usaha.
              </p>
            </div>

            <div className="flex flex-col gap-3">
              {DATA_GUARANTEES.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="flex items-start gap-3.5 rounded-[14px] border border-[#E5E5EA] bg-[#FFFFFF] p-4"
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#E8F2FF] text-[#0066D6]"
                    >
                      <Icon size={20} weight="regular" />
                    </span>
                    <div className="flex flex-col gap-1">
                      <h3 className="text-sm font-semibold text-[#1D1D1F]">
                        {item.title}
                      </h3>
                      <p className="text-[13px] leading-relaxed text-[#6E6E73]">
                        {item.detail}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.div>

          {/* Kanan: FAQ Accordion */}
          <motion.div
            initial={{ opacity: 0, y: dist(16) }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: dur(0.5), delay: dur(0.08), ease: APPLE_EASE }}
            className="flex flex-col gap-3"
          >
            <h3 className="text-lg font-semibold text-[#1D1D1F]">
              Pertanyaan yang Sering Diajukan
            </h3>
            <div className="flex flex-col gap-2.5">
              {FAQ_ITEMS.map((faq) => {
                const isOpen = openFaqId === faq.id;
                const panelId = `${faq.id}-panel`;
                return (
                  <div
                    key={faq.id}
                    className={cn(
                      "overflow-hidden rounded-[14px] border bg-[#FFFFFF] transition-colors",
                      isOpen ? "border-[#007AFF]/50" : "border-[#E5E5EA]"
                    )}
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpenFaqId(isOpen ? "" : faq.id)}
                      className="flex min-h-[56px] w-full items-center justify-between gap-4 px-5 py-3.5 text-left"
                    >
                      <span className="text-sm font-semibold text-[#1D1D1F]">
                        {faq.question}
                      </span>
                      <CaretDown
                        size={18}
                        weight="bold"
                        aria-hidden="true"
                        className={cn(
                          "shrink-0 text-[#6E6E73] transition-transform duration-200",
                          isOpen && "rotate-180 text-[#0066D6]"
                        )}
                      />
                    </button>

                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          id={panelId}
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: dur(0.24), ease: APPLE_EASE }}
                          className="overflow-hidden"
                        >
                          <p className="border-t border-[#E5E5EA] px-5 py-4 text-[13px] leading-relaxed text-[#6E6E73]">
                            {faq.answer}
                          </p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </motion.div>
        </div>
      </section>
    </>
  );
}
