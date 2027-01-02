"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  CalendarCheck,
  CheckCircle,
  Clock,
  FileXls,
  GameController,
  PaperPlaneTilt,
  SlidersHorizontal,
  Table,
  Users,
  WarningCircle,
} from "@phosphor-icons/react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { Badge } from "@/components/ui/Badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { useWorkspace } from "@/context/WorkspaceContext";
import { cn } from "@/lib/cn";

interface BannerConfig {
  eyebrow: string;
  heading: string;
  description: string;
  ctaLabel: string;
  ctaHref?: string;
  onCtaClick?: () => void;
}

export default function DashboardPage() {
  const router = useRouter();
  const reduced = useReducedMotion();
  const dur = (s: number) => (reduced ? 0 : s);
  const dist = (px: number) => (reduced ? 0 : px);
  const {
    sheetsSource,
    isSheetsConnected,
    isSchemaApproved,
    isAgentConfigured,
    isTelegramConnected,
    isBotPublished,
    completedStepsCount,
    businessProfile,
    activePreset,
    sheets,
    bookings,
    activityLogs,
    lastSyncedAt,
    availableUnitsCount,
    totalUnitsCount,
    activeBookingsCount,
    totalCustomersCount,
  } = useWorkspace();

  let banner: BannerConfig;
  if (sheetsSource.file && !isSchemaApproved) {
    banner = {
      eyebrow: "Langkah 2 dari 4",
      heading: "Periksa struktur Google Sheets",
      description: "Tinjau nama tab dan header dari " + sheetsSource.file.title + " sebelum memetakan aturan booking.",
      ctaLabel: "Tinjau Struktur",
      ctaHref: "/schema/default",
    };
  } else if (!isSheetsConnected) {
    banner = {
      eyebrow: "Langkah 1 dari 4",
      heading: sheetsSource.connected ? "Pilih spreadsheet operasional" : "Mulai: Hubungkan Google Sheets",
      description:
        "Pilih spreadsheet usaha Anda untuk melihat tab dan header kolom langsung dari Google Sheets.",
      ctaLabel: sheetsSource.connected ? "Pilih Google Sheets" : "Hubungkan Google Sheets",
      ctaHref: "/integrations/sheets",
    };
  } else if (!isSchemaApproved) {
    banner = {
      eyebrow: "Langkah 2 dari 4",
      heading: "Lanjut: Review Struktur Data",
      description:
        `Pastikan kolom dan relasi foreign key antara tab ${activePreset.resourceSheetName}, ${activePreset.customerSheetName}, dan ${activePreset.bookingSheetName} sudah sesuai sebelum bot membaca data.`,
      ctaLabel: "Review Struktur Data",
      ctaHref: "/schema/default",
    };
  } else if (!isAgentConfigured) {
    banner = {
      eyebrow: "Langkah 3 dari 4",
      heading: "Lanjut: Atur Aturan AI Agent",
      description:
        "Tentukan gaya bahasa, jam operasional, dan aturan validasi booking agar jawaban bot Telegram selalu akurat.",
      ctaLabel: "Konfigurasi AI Agent",
      ctaHref: "/agents/default",
    };
  } else if (!isTelegramConnected) {
    banner = {
      eyebrow: "Langkah 4 dari 4",
      heading: "Langkah Terakhir: Hubungkan Telegram Bot",
      description:
        "Hubungkan token dari BotFather untuk menyiapkan balasan layanan, harga, dan ketersediaan.",
      ctaLabel: "Hubungkan Telegram",
      ctaHref: "/integrations/telegram",
    };
  } else if (!isBotPublished) {
    banner = {
      eyebrow: "Langkah 4 dari 4",
      heading: "Aktifkan Penerimaan Pesan Telegram",
      description:
        "Token bot sudah terverifikasi. Pasang webhook HTTPS agar bot mulai membalas pesan pelanggan.",
      ctaLabel: "Aktifkan Bot",
      ctaHref: "/integrations/telegram",
    };
  } else {
    banner = {
      eyebrow: "Operasional Aktif",
      heading: `Bot ${businessProfile.name} Aktif`,
      description: `Bot Telegram aktif membalas pertanyaan layanan, harga, dan ketersediaan dari ${businessProfile.spreadsheetTitle}. Booking otomatis belum aktif.`,
      ctaLabel: "Buka Simulasi Chat",
      ctaHref: "/simulator",
    };
  }

  const activationSteps = [
    {
      step: 1,
      title: "Hubungkan Google Sheets",
      href: "/integrations/sheets",
      done: isSheetsConnected,
      active: !isSheetsConnected,
    },
    {
      step: 2,
      title: "Review Struktur Data",
      href: "/schema/default",
      done: isSchemaApproved,
      active: isSheetsConnected && !isSchemaApproved,
    },
    {
      step: 3,
      title: "Atur Aturan AI Agent",
      href: "/agents/default",
      done: isAgentConfigured,
      active: isSheetsConnected && isSchemaApproved && !isAgentConfigured,
    },
    {
      step: 4,
      title: "Hubungkan Telegram Bot",
      href: "/integrations/telegram",
      done: isBotPublished,
      active:
        isSheetsConnected &&
        isSchemaApproved &&
        isAgentConfigured &&
        !isBotPublished,
    },
  ];

  const recentBookings = bookings.slice(0, 4);
  const recentLogs = activityLogs.slice(0, 4);

  const botStatusLabel = isBotPublished ? "Aktif" : isTelegramConnected ? "Perlu Aktivasi" : "Draft";

  const botStatusVariant = isBotPublished ? "success" : isTelegramConnected ? "info" : "warning";

  return (
    <DashboardShell title="Dashboard">
      <div className="mx-auto flex max-w-6xl flex-col gap-5">
        {/* Banner Operasional Gelap (selaras dengan fluted glass Hero Landing Page) */}
        <motion.section
          aria-label="Status aktivasi workspace"
          initial={{ opacity: 0, y: dist(12) }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: dur(0.4), ease: [0.22, 1, 0.36, 1] }}
          style={{
            backgroundColor: "#1D1D1F",
            backgroundImage:
              "radial-gradient(ellipse 65% 95% at 88% 100%, rgba(0, 122, 255, 0.32) 0%, rgba(0, 102, 214, 0.12) 48%, rgba(29, 29, 31, 0) 100%)",
          }}
          className="relative overflow-hidden rounded-[16px] text-[#FFFFFF] shadow-[0_10px_28px_rgba(29,29,31,0.12)]"
        >
          <div
            aria-hidden="true"
            style={{
              backgroundImage:
                "repeating-linear-gradient(90deg, rgba(255, 255, 255, 0.04) 0px, rgba(255, 255, 255, 0.04) 1px, rgba(255, 255, 255, 0.01) 1px, rgba(255, 255, 255, 0.01) 28px, transparent 28px, transparent 56px)",
            }}
            className="pointer-events-none absolute inset-0"
          />
          <div className="relative z-10 h-[3px] w-full bg-[#007AFF]" aria-hidden="true" />
          <div className="relative z-10 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div className="max-w-2xl">
              <p className="font-mono text-xs font-medium tracking-wider text-[#8AC4FF] uppercase">
                {banner.eyebrow}
              </p>
              <h2 className="mt-1.5 text-xl font-bold tracking-tight text-[#FFFFFF] sm:text-2xl">
                {banner.heading}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#AAAAAA]">
                {banner.description}
              </p>
            </div>

            <div className="shrink-0">
              {banner.ctaHref ? (
                <Link
                  href={banner.ctaHref}
                  className="group inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[10px] bg-[#FFFFFF] px-4 py-2.5 text-sm font-semibold text-[#1D1D1F] transition-colors hover:bg-[#E8F2FF]"
                >
                  <span>{banner.ctaLabel}</span>
                  <ArrowRight size={16} weight="bold" aria-hidden="true" className="transition-transform duration-150 group-hover:translate-x-0.5" />
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={banner.onCtaClick}
                  className="group inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[10px] bg-[#FFFFFF] px-4 py-2.5 text-sm font-semibold text-[#1D1D1F] transition-colors hover:bg-[#E8F2FF]"
                >
                  <span>{banner.ctaLabel}</span>
                  <ArrowRight size={16} weight="bold" aria-hidden="true" className="transition-transform duration-150 group-hover:translate-x-0.5" />
                </button>
              )}
            </div>
          </div>
        </motion.section>

        {/* Baris 4 Kartu Ringkasan Operasional (hanya saat Google Sheets terhubung) */}
        {isSheetsConnected && !sheetsSource.file && (
          <section
            aria-label="Ringkasan operasional"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <Card className="flex flex-col justify-between gap-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#007AFF]/45 hover:shadow-[0_8px_24px_rgba(29,29,31,0.06)]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-[#6E6E73]">
                  {activePreset.resourceMetricTitle}
                </span>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E8F2FF] text-[#0066D6]">
                  <GameController size={18} weight="regular" aria-hidden="true" />
                </span>
              </div>
              <div>
                <p className="text-2xl font-bold tracking-tight text-[#1D1D1F]">
                  <AnimatedNumber value={availableUnitsCount} /> / <AnimatedNumber value={totalUnitsCount} /> {activePreset.resourceMetricUnit}
                </p>
                <p className="mt-1 text-xs text-[#6E6E73]">
                  Dari tab{" "}
                  <span className="font-mono font-medium text-[#1D1D1F]">
                    {activePreset.resourceSheetName}
                  </span>
                </p>
              </div>
            </Card>

            <Card className="flex flex-col justify-between gap-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#007AFF]/45 hover:shadow-[0_8px_24px_rgba(29,29,31,0.06)]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-[#6E6E73]">
                  {activePreset.bookingMetricTitle}
                </span>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E8F2FF] text-[#0066D6]">
                  <CalendarCheck size={18} weight="regular" aria-hidden="true" />
                </span>
              </div>
              <div>
                <p className="text-2xl font-bold tracking-tight text-[#1D1D1F]">
                  <AnimatedNumber value={activeBookingsCount} /> transaksi
                </p>
                <p className="mt-1 text-xs text-[#6E6E73]">
                  Dari tab{" "}
                  <span className="font-mono font-medium text-[#1D1D1F]">
                    {activePreset.bookingSheetName}
                  </span>
                </p>
              </div>
            </Card>

            <Card className="flex flex-col justify-between gap-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#007AFF]/45 hover:shadow-[0_8px_24px_rgba(29,29,31,0.06)]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-[#6E6E73]">
                  Total Pelanggan
                </span>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E8F2FF] text-[#0066D6]">
                  <Users size={18} weight="regular" aria-hidden="true" />
                </span>
              </div>
              <div>
                <p className="text-2xl font-bold tracking-tight text-[#1D1D1F]">
                  <AnimatedNumber value={totalCustomersCount} /> Pelanggan
                </p>
                <p className="mt-1 text-xs text-[#6E6E73]">
                  Dari tab{" "}
                  <span className="font-mono font-medium text-[#1D1D1F]">
                    Pelanggan
                  </span>
                </p>
              </div>
            </Card>

            <Card className="flex flex-col justify-between gap-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#007AFF]/45 hover:shadow-[0_8px_24px_rgba(29,29,31,0.06)]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-[#6E6E73]">
                  Status Bot &amp; Sinkronisasi
                </span>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E8F2FF] text-[#0066D6]">
                  <PaperPlaneTilt size={18} weight="regular" aria-hidden="true" />
                </span>
              </div>
              <div>
                <div className="flex items-center">
                  <Badge variant={botStatusVariant} className="text-sm py-1.5 px-3">
                    {botStatusLabel}
                  </Badge>
                </div>
                <p className="mt-2 text-xs text-[#6E6E73]">
                  Sinkron: {lastSyncedAt}
                </p>
              </div>
            </Card>
          </section>
        )}

        {/* Grid Konten Utama 2 Kolom (Kiri ~65% / Kanan ~35%) */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Kolom Kiri */}
          <div className="flex flex-col gap-5 lg:col-span-8">
            {/* 1. Kartu Struktur Sheet Terdeteksi */}
            <Card>
              <CardHeader className="flex-row items-center justify-between gap-3">
                <div>
                  <CardTitle>Struktur Sheet Terdeteksi</CardTitle>
                  <CardDescription>
                    {sheetsSource.file ? "File Google Sheets milik usaha Anda." : isSheetsConnected
                      ? `Contoh data: ${businessProfile.spreadsheetTitle}.`
                      : "Hubungkan spreadsheet usaha Anda agar struktur kolom terbaca otomatis."}
                  </CardDescription>
                </div>
                {isSheetsConnected && (
                  <Link
                    href="/schema/default"
                    className="shrink-0 text-xs font-semibold text-[#0066D6] hover:underline"
                  >
                    Lihat Struktur Data
                  </Link>
                )}
              </CardHeader>

              <CardContent>
                {sheetsSource.file ? (
                  <div className="py-4">
                    <p className="break-words text-sm font-semibold">{sheetsSource.file.title}</p>
                    <p className="mt-1 text-sm text-[#6E6E73]">Pratinjau menampilkan header baris pertama setiap tab. Transaksi simulasi tersimpan terpisah.</p>
                    <Link href="/integrations/sheets" className="mt-4 inline-block text-sm font-semibold text-[#0066D6]">Buka pratinjau Google Sheets</Link>
                  </div>
                ) : !isSheetsConnected ? (
                  <div className="flex flex-col items-center justify-center py-8 text-center">
                    <div
                      aria-hidden="true"
                      className="flex h-20 w-20 items-center justify-center rounded-full bg-[#F5F5F7] text-[#1D1D1F]"
                    >
                      <Table size={48} weight="regular" />
                    </div>
                    <h3 className="mt-4 text-base font-semibold text-[#1D1D1F]">
                      Belum ada Google Sheets terhubung
                    </h3>
                    <p className="mt-1.5 max-w-md text-sm leading-relaxed text-[#6E6E73]">
                      Sambungkan file Google Sheets operasional Anda untuk mendeteksi tab unit, pelanggan, dan transaksi penyewaan.
                    </p>
                    <Link
                      href="/integrations/sheets"
                      className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-[10px] bg-[#0066D6] px-4 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#0052AD] transition-colors"
                    >
                      Hubungkan Google Sheets
                    </Link>
                  </div>
                ) : (
                  <div className="overflow-x-auto -mx-5 px-5">
                    <table className="w-full min-w-[520px] border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#E5E5EA] text-xs font-semibold text-[#6E6E73]">
                          <th className="pb-2.5 pr-4">Nama Sheet</th>
                          <th className="pb-2.5 pr-4">Kolom Kunci</th>
                          <th className="pb-2.5 pr-4">Baris</th>
                          <th className="pb-2.5 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E5EA]">
                        {sheets.map((sheet) => {
                          const isPenyewaan = sheet.name === activePreset.bookingSheetName;
                          const needsReview = isPenyewaan && !isSchemaApproved;
                          const columnSummary = sheet.columns
                            .slice(0, 3)
                            .map((c) => c.key)
                            .join(", ");

                          return (
                            <tr
                              key={sheet.name}
                              onClick={
                                isPenyewaan
                                  ? () => router.push("/schema/default")
                                  : undefined
                              }
                              className={cn(
                                "transition-colors",
                                isPenyewaan &&
                                  "cursor-pointer hover:bg-[#F5F5F7]"
                              )}
                            >
                              <td className="py-3.5 pr-4">
                                {isPenyewaan ? (
                                  <Link
                                    href="/schema/default"
                                    className="font-mono text-sm font-semibold text-[#0066D6] hover:underline"
                                  >
                                    {sheet.name}
                                  </Link>
                                ) : (
                                  <span className="font-mono text-sm font-semibold text-[#1D1D1F]">
                                    {sheet.name}
                                  </span>
                                )}
                              </td>
                              <td className="py-3.5 pr-4 font-mono text-xs text-[#6E6E73]">
                                {columnSummary}
                              </td>
                              <td className="py-3.5 pr-4 text-sm text-[#1D1D1F]">
                                {sheet.rows.length} baris
                              </td>
                              <td className="py-3.5 text-right">
                                {needsReview ? (
                                  <Badge
                                    variant="warning"
                                    icon={
                                      <WarningCircle
                                        size={15}
                                        weight="fill"
                                        aria-hidden="true"
                                        className="shrink-0"
                                      />
                                    }
                                  >
                                    Perlu Review
                                  </Badge>
                                ) : (
                                  <Badge
                                    variant="success"
                                    icon={
                                      <CheckCircle
                                        size={15}
                                        weight="fill"
                                        aria-hidden="true"
                                        className="shrink-0"
                                      />
                                    }
                                  >
                                    Terverifikasi
                                  </Badge>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* 2. Kartu Booking Terbaru (hanya saat Google Sheets terhubung) */}
            {isSheetsConnected && !sheetsSource.file && (
              <Card>
                <CardHeader className="flex-row items-center justify-between gap-3">
                  <div>
                    <CardTitle>Booking Terbaru</CardTitle>
                    <CardDescription>
                      Transaksi terbaru dari tab{" "}
                      <span className="font-mono text-[#1D1D1F]">{activePreset.bookingSheetName}</span>.
                    </CardDescription>
                  </div>
                  <Link
                    href="/simulator"
                    className="shrink-0 text-xs font-semibold text-[#0066D6] hover:underline"
                  >
                    Uji di Simulasi Chat
                  </Link>
                </CardHeader>

                <CardContent>
                  {recentBookings.length === 0 ? (
                    <p className="py-6 text-center text-sm text-[#6E6E73]">
                      Belum ada transaksi penyewaan tercatat.
                    </p>
                  ) : (
                    <div className="overflow-x-auto -mx-5 px-5">
                      <table className="w-full min-w-[520px] border-collapse text-left text-sm">
                        <thead>
                          <tr className="border-b border-[#E5E5EA] text-xs font-semibold text-[#6E6E73]">
                            <th className="pb-2.5 pr-4">ID Sewa</th>
                            <th className="pb-2.5 pr-4">Pelanggan</th>
                            <th className="pb-2.5 pr-4">Unit</th>
                            <th className="pb-2.5 pr-4">Durasi</th>
                            <th className="pb-2.5 text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E5E5EA]">
                          {recentBookings.map((item) => (
                            <tr key={item.sewa_id}>
                              <td className="py-3.5 pr-4 font-mono text-xs font-semibold text-[#1D1D1F]">
                                {item.sewa_id}
                              </td>
                              <td className="py-3.5 pr-4 font-medium text-[#1D1D1F]">
                                {item.nama_pelanggan}
                              </td>
                              <td className="py-3.5 pr-4 font-mono text-xs text-[#6E6E73]">
                                {item.unit_id}
                              </td>
                              <td className="py-3.5 pr-4 text-sm text-[#1D1D1F]">
                                {item.durasi_jam} {activePreset.unitLabel}
                              </td>
                              <td className="py-3.5 text-right">
                                {item.status === "Aktif" ? (
                                  <Badge variant="info">Aktif</Badge>
                                ) : (
                                  <Badge variant="success">Selesai</Badge>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* 3. Kartu Alur Kerja Bot (datar 3 node tanpa kotak abu-abu bersarang) */}
            <Card>
              <CardHeader>
                <CardTitle>Alur Kerja Bot</CardTitle>
                <CardDescription>
                  {sheetsSource.file
                    ? "Contoh alur untuk simulasi. Aplikasi belum menulis transaksi ke spreadsheet pilihan Anda."
                    : "Ringkasan proses otomatis saat pelanggan mengirim pesan booking lewat Telegram."}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ol className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <li className="flex flex-1 items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E8F2FF] text-[#0066D6]" aria-hidden="true"><PaperPlaneTilt size={18} weight="regular" /></span>
                    <div>
                      <p className="text-sm font-semibold text-[#1D1D1F]">
                        Pesan Telegram
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-[#6E6E73]">
                        Pelanggan kirim permintaan unit, jadwal, dan nomor HP.
                      </p>
                    </div>
                  </li>

                  <li aria-hidden="true" className="hidden shrink-0 text-[#8E8E93] sm:block">
                    <ArrowRight size={18} weight="bold" />
                  </li>

                  <li className="flex flex-1 items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E8F2FF] text-[#0066D6]" aria-hidden="true"><SlidersHorizontal size={18} weight="regular" /></span>
                    <div>
                      <p className="text-sm font-semibold text-[#1D1D1F]">
                        AI Agent &amp; Validasi
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-[#6E6E73]">
                        Cek unit kosong dan hitung tarif sesuai aturan usaha.
                      </p>
                    </div>
                  </li>

                  <li aria-hidden="true" className="hidden shrink-0 text-[#8E8E93] sm:block">
                    <ArrowRight size={18} weight="bold" />
                  </li>

                  <li className="flex flex-1 items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E8F2FF] text-[#0066D6]" aria-hidden="true"><FileXls size={18} weight="regular" /></span>
                    <div>
                      <p className="text-sm font-semibold text-[#1D1D1F]">
                        Simpan ke Sheets
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-[#6E6E73]">
                        Catat baris transaksi baru ke tab{" "}
                        <span className="font-mono text-[#1D1D1F]">{activePreset.bookingSheetName}</span>.
                      </p>
                    </div>
                  </li>
                </ol>
              </CardContent>
            </Card>
          </div>

          {/* Kolom Kanan */}
          <div className="flex flex-col gap-5 lg:col-span-4">
            {/* 1. Kartu Langkah Aktivasi */}
            <Card>
              <CardHeader className="flex-row items-center justify-between gap-2">
                <CardTitle>Langkah Aktivasi</CardTitle>
                <span className="text-xs font-semibold text-[#6E6E73]">
                  {completedStepsCount} dari 4 selesai
                </span>
              </CardHeader>
              <CardContent>
                <div
                  role="progressbar"
                  aria-label="Progres langkah aktivasi"
                  aria-valuenow={completedStepsCount}
                  aria-valuemin={0}
                  aria-valuemax={4}
                  className="mb-3.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E5EA]"
                >
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.round((completedStepsCount / 4) * 100)}%` }}
                    transition={{ type: "spring", stiffness: 260, damping: 28 }}
                    className={cn(
                      "h-full rounded-full",
                      completedStepsCount >= 4 ? "bg-[#1B7A32]" : "bg-[#007AFF]"
                    )}
                  />
                </div>
                <ol className="flex flex-col gap-2">
                  {activationSteps.map((item) => (
                    <li key={item.step}>
                      <Link
                        href={item.href}
                        className={cn(
                          "flex min-h-[44px] items-center justify-between gap-3 rounded-[10px] border px-3 py-2.5 text-sm transition-colors",
                          item.active
                            ? "border-[#C7DFFF] bg-[#E8F2FF] text-[#0066D6]"
                            : "border-[#E5E5EA] bg-[#FFFFFF] text-[#1D1D1F] hover:bg-[#F5F5F7]"
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <span
                            aria-hidden="true"
                            className={cn(
                              "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                              item.done
                                ? "bg-[#EBF7EE] text-[#1B7A32]"
                                : item.active
                                ? "bg-[#007AFF] text-[#FFFFFF]"
                                : "bg-[#F5F5F7] text-[#6E6E73]"
                            )}
                          >
                            {item.done ? (
                              <CheckCircle size={15} weight="fill" />
                            ) : (
                              item.step
                            )}
                          </span>
                          <span className="truncate font-medium">
                            {item.title}
                          </span>
                        </span>

                        {item.done ? (
                          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#1B7A32]">
                            <CheckCircle size={14} weight="fill" aria-hidden="true" />
                            <span>Selesai</span>
                          </span>
                        ) : item.active ? (
                          <span className="shrink-0 text-xs font-semibold text-[#0066D6]">
                            Aktif
                          </span>
                        ) : (
                          <span className="shrink-0 text-xs font-medium text-[#6E6E73]">
                            Belum
                          </span>
                        )}
                      </Link>
                    </li>
                  ))}
                </ol>
              </CardContent>
            </Card>

            {/* 2. Kartu Status Integrasi */}
            <Card>
              <CardHeader>
                <CardTitle>Status Integrasi</CardTitle>
                <CardDescription>
                  Koneksi sumber data dan saluran chat aktif.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col divide-y divide-[#E5E5EA]">
                <div className="flex items-center justify-between gap-3 pb-3.5">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#1D1D1F]">
                      Google Sheets
                    </p>
                    <div className="mt-1">
                      {sheetsSource.connected && !sheetsSource.file ? <Badge variant="info">Pilih file</Badge> : isSheetsConnected ? (
                        <Badge variant="success">{sheetsSource.file ? "Terhubung" : "Demo"}</Badge>
                      ) : (
                        <Badge variant="neutral">Belum Terhubung</Badge>
                      )}
                    </div>
                  </div>
                  <Link
                    href="/integrations/sheets"
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[10px] border border-[#8E8E93] bg-[#FFFFFF] px-3.5 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors"
                  >
                    {isSheetsConnected ? "Kelola" : "Hubungkan"}
                  </Link>
                </div>

                <div className="flex items-center justify-between gap-3 pt-3.5">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#1D1D1F]">
                      Telegram Bot
                    </p>
                    <div className="mt-1">
                      {isTelegramConnected ? (
                        <Badge variant="success">
                          {isBotPublished ? "Bot Aktif" : "Terhubung"}
                        </Badge>
                      ) : (
                        <Badge variant="neutral">Belum Terhubung</Badge>
                      )}
                    </div>
                  </div>
                  <Link
                    href="/integrations/telegram"
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[10px] border border-[#8E8E93] bg-[#FFFFFF] px-3.5 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors"
                  >
                    {isTelegramConnected ? "Kelola" : "Hubungkan"}
                  </Link>
                </div>
              </CardContent>
            </Card>

            {/* 3. Kartu Aktivitas Bot Terbaru (hanya saat Google Sheets terhubung) */}
            {isSheetsConnected && !sheetsSource.file && (
              <Card>
                <CardHeader>
                  <CardTitle>Aktivitas Bot Terbaru</CardTitle>
                  <CardDescription>
                    Log eksekusi tool AI Agent ke Google Sheets.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <ul className="flex flex-col divide-y divide-[#E5E5EA]">
                    {recentLogs.map((log) => (
                      <li
                        key={log.id}
                        className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-mono text-xs font-semibold text-[#1D1D1F]">
                            {log.action}
                          </p>
                          <p className="mt-0.5 truncate font-mono text-xs text-[#6E6E73]">
                            {log.target}
                          </p>
                          <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#6E6E73]">
                            <Clock size={12} weight="regular" aria-hidden="true" />
                            <span>{log.timestampWib}</span>
                          </p>
                        </div>
                        <Badge variant="success" className="shrink-0">
                          {log.status}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
