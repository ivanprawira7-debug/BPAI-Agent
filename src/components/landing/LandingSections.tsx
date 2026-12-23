"use client";

import React from "react";
import Link from "next/link";
import {
  CalendarCheck,
  Camera,
  ChatCircleDots,
  Database,
  FileXls,
  GameController,
  GitBranch,
  Key,
  LockSimple,
  PaperPlaneTilt,
  Scissors,
  ShieldCheck,
  SlidersHorizontal,
  Table,
} from "@phosphor-icons/react";
import { cn } from "@/lib/cn";

const CORE_FEATURES = [
  {
    title: "Koneksi Google Sheets OAuth",
    description:
      "Tautkan file spreadsheet operasional usaha Anda langsung dari akun Google tanpa memindahkan data ke database baru.",
    icon: FileXls,
    highlighted: true,
  },
  {
    title: "Deteksi Skema & Relasi",
    description:
      "Membaca tab Data_PS, Pelanggan, dan Penyewaan beserta relasi foreign key untuk memastikan data tetap konsisten.",
    icon: GitBranch,
    highlighted: false,
  },
  {
    title: "Validasi Ketersediaan Unit",
    description:
      "Bot mengecek tab unit dan jadwal aktif sebelum menawarkan slot waktu agar tidak terjadi bentrok booking.",
    icon: CalendarCheck,
    highlighted: false,
  },
  {
    title: "Pencatatan Booking Otomatis",
    description:
      "Setiap konfirmasi pelanggan di Telegram langsung ditulis menjadi baris transaksi baru di tab Penyewaan.",
    icon: Table,
    highlighted: false,
  },
  {
    title: "Aturan Operasional Usaha",
    description:
      "Atur jam buka, durasi minimum, gaya bahasa, dan daftar tarif agar jawaban AI Agent sesuai kebijakan toko.",
    icon: SlidersHorizontal,
    highlighted: false,
  },
  {
    title: "Simulasi Chat & Tool-Call",
    description:
      "Uji percakapan booking sebelum bot tayang dan pantau argumen pemanggilan fungsi secara transparan.",
    icon: ChatCircleDots,
    highlighted: false,
  },
  {
    title: "Integrasi Telegram BotFather",
    description:
      "Hubungkan token BotFather dalam hitungan menit dengan webhook otomatis dan tombol publikasi satu klik.",
    icon: PaperPlaneTilt,
    highlighted: false,
  },
  {
    title: "Kunci API & Log Aktivitas",
    description:
      "Pantau setiap pembacaan dan penulisan ke Google Sheets lengkap dengan waktu WIB serta pengelolaan API key.",
    icon: Key,
    highlighted: false,
  },
];

const FOUR_STEPS = [
  {
    step: "01",
    title: "Hubungkan Google Sheets",
    description:
      "Pilih spreadsheet operasional usaha Anda agar BPAI Agent dapat membaca daftar unit, pelanggan, dan transaksi.",
  },
  {
    step: "02",
    title: "Review Struktur Data",
    description:
      "Periksa kolom kunci dan relasi antar tab lalu setujui skema sebelum bot diizinkan menulis baris baru.",
  },
  {
    step: "03",
    title: "Atur Aturan AI Agent",
    description:
      "Tetapkan jam operasional, aturan durasi, dan sapaan pelanggan lalu uji langsung lewat Simulasi Chat.",
  },
  {
    step: "04",
    title: "Hubungkan Telegram Bot",
    description:
      "Masukkan token BotFather dan publikasikan bot agar pelanggan dapat melakukan booking otomatis.",
  },
];

const UMKM_FITS = [
  {
    title: "Rental PlayStation",
    detail: "Cek unit PS4/PS5 kosong, tarif per jam, dan catat durasi sewa otomatis.",
    icon: GameController,
  },
  {
    title: "Sewa Lapangan",
    detail: "Kelola slot jam futsal, badminton, atau mini soccer per lapangan tanpa bentrok.",
    icon: CalendarCheck,
  },
  {
    title: "Barbershop & Salon",
    detail: "Jadwalkan kursi layanan, pilihan kapster, dan pengingat waktu kedatangan.",
    icon: Scissors,
  },
  {
    title: "Sewa Kamera & Alat",
    detail: "Pantau ketersediaan bodi kamera, lensa, dan durasi pinjam harian dari satu sheet.",
    icon: Camera,
  },
];

const DATA_CONTROLS = [
  {
    title: "Spreadsheet Tetap di Google Drive Anda",
    description:
      "Pemilik usaha memegang kendali penuh atas file Google Sheets dan dapat mencabut akses kapan saja.",
    icon: Database,
  },
  {
    title: "Persetujuan Skema Sebelum Penulisan",
    description:
      "Bot tidak menulis ke tab mana pun sebelum struktur kolom dan relasi foreign key Anda setujui.",
    icon: ShieldCheck,
  },
  {
    title: "Jejak Eksekusi Tercatat per Aksi",
    description:
      "Setiap pemanggilan check_availability dan create_booking tercatat di log aktivitas lengkap dengan jam WIB.",
    icon: LockSimple,
  },
];

export function LandingSections() {
  return (
    <>
      {/* Seksi Fitur Inti (#F5F5F7, id="fitur") */}
      <section id="fitur" className="bg-[#F5F5F7] py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <p className="font-mono text-xs font-semibold tracking-wider text-[#0066D6] uppercase">
            FITUR INTI BPAI AGENT
          </p>
          <h2 className="mt-2.5 max-w-3xl text-2xl font-bold tracking-tight sm:text-4xl">
            <span className="text-[#1D1D1F]">Semua alat untuk menjalankan </span>
            <span className="text-[#0066D6]">bot otomatis </span>
            <span className="text-[#6E6E73]">dari spreadsheet.</span>
          </h2>

          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CORE_FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <article
                  key={feature.title}
                  className={cn(
                    "flex flex-col rounded-[14px] border p-5",
                    feature.highlighted
                      ? "border-[#0066D6] bg-[#0066D6] text-[#FFFFFF]"
                      : "border-[#E5E5EA] bg-[#FFFFFF] text-[#1D1D1F]"
                  )}
                >
                  <div
                    aria-hidden="true"
                    className={cn(
                      "flex h-12 w-12 items-center justify-center rounded-full",
                      feature.highlighted
                        ? "bg-[#FFFFFF]/15 text-[#FFFFFF]"
                        : "bg-[#E8F2FF] text-[#007AFF]"
                    )}
                  >
                    <Icon size={24} weight="regular" />
                  </div>
                  <h3 className="mt-4 text-base font-semibold tracking-tight">
                    {feature.title}
                  </h3>
                  <p
                    className={cn(
                      "mt-2 text-sm leading-relaxed",
                      feature.highlighted ? "text-[#E8F2FF]" : "text-[#6E6E73]"
                    )}
                  >
                    {feature.description}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Seksi Alur 4 Langkah (#FFFFFF, id="cara-kerja") */}
      <section id="cara-kerja" className="bg-[#FFFFFF] py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <p className="font-mono text-xs font-semibold tracking-wider text-[#0066D6] uppercase">
              ALUR AKTIVASI 4 LANGKAH
            </p>
            <h2 className="mt-2.5 text-2xl font-bold tracking-tight text-[#1D1D1F] sm:text-3xl">
              Dari spreadsheet biasa hingga bot Telegram aktif.
            </h2>
          </div>

          <ol className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {FOUR_STEPS.map((item) => (
              <li
                key={item.step}
                className="flex flex-col border-t-2 border-[#E5E5EA] pt-4"
              >
                <span className="font-mono text-xs font-semibold text-[#0066D6]">
                  LANGKAH {item.step}
                </span>
                <h3 className="mt-2 text-base font-semibold text-[#1D1D1F]">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#6E6E73]">
                  {item.description}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Seksi Studi Kasus Rental PS Nusantara & Kecocokan UMKM (#FFFFFF, id="studi-kasus") */}
      <section
        id="studi-kasus"
        className="border-t border-[#E5E5EA] bg-[#FFFFFF] py-16 sm:py-20"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
            <div className="rounded-[16px] border border-[#E5E5EA] bg-[#F5F5F7] p-6 lg:col-span-7">
              <p className="font-mono text-xs font-semibold tracking-wider text-[#0066D6] uppercase">
                STUDI KASUS OPERASIONAL
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#1D1D1F]">
                Rental PS Nusantara
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#6E6E73]">
                Mengelola 4 unit konsol PS5 dan PS4 Pro dengan satu spreadsheet berisi 3 tab yang saling terhubung melalui kunci relasi.
              </p>

              <div className="mt-5 flex flex-col gap-3">
                <div className="rounded-[12px] border border-[#E5E5EA] bg-[#FFFFFF] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-sm font-semibold text-[#1D1D1F]">
                      Data_PS
                    </span>
                    <span className="font-mono text-xs text-[#6E6E73]">
                      unit_id, tipe_ps, tarif, status
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-[#6E6E73]">
                    Menyimpan daftar unit konsol, tarif per jam, dan status ketersediaan terkini.
                  </p>
                </div>

                <div className="rounded-[12px] border border-[#E5E5EA] bg-[#FFFFFF] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-sm font-semibold text-[#1D1D1F]">
                      Pelanggan
                    </span>
                    <span className="font-mono text-xs text-[#6E6E73]">
                      pelanggan_id, nama, nomor_hp, telegram
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-[#6E6E73]">
                    Menyimpan nama lengkap, nomor HP aktif, dan username Telegram pelanggan.
                  </p>
                </div>

                <div className="rounded-[12px] border border-[#E5E5EA] bg-[#FFFFFF] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-sm font-semibold text-[#0066D6]">
                      Penyewaan
                    </span>
                    <span className="font-mono text-xs text-[#6E6E73]">
                      sewa_id, pelanggan_id, unit_id, durasi_jam, status
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-[#6E6E73]">
                    Terhubung ke{" "}
                    <span className="font-mono text-[#1D1D1F]">Data_PS.unit_id</span> dan{" "}
                    <span className="font-mono text-[#1D1D1F]">Pelanggan.pelanggan_id</span> untuk mencegah salah input.
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              <p className="font-mono text-xs font-semibold tracking-wider text-[#6E6E73] uppercase">
                COCOK UNTUK BERBAGAI UMKM JASA
              </p>
              <h3 className="mt-2 text-xl font-bold tracking-tight text-[#1D1D1F]">
                Satu pola kerja untuk jadwal berbasis unit atau kursi.
              </h3>
              <ul className="mt-5 flex flex-col divide-y divide-[#E5E5EA] border-y border-[#E5E5EA]">
                {UMKM_FITS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.title} className="flex items-start gap-3.5 py-4">
                      <Icon
                        size={22}
                        weight="regular"
                        aria-hidden="true"
                        className="mt-0.5 shrink-0 text-[#007AFF]"
                      />
                      <div>
                        <p className="text-sm font-semibold text-[#1D1D1F]">
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-xs leading-relaxed text-[#6E6E73]">
                          {item.detail}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Seksi Kontrol Data (id="kontrol-data") */}
      <section
        id="kontrol-data"
        className="border-t border-[#E5E5EA] bg-[#F5F5F7] py-14 sm:py-16"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <p className="font-mono text-xs font-semibold tracking-wider text-[#0066D6] uppercase">
            KONTROL DATA PENUH
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#1D1D1F]">
            Transparan di setiap pembacaan dan penulisan spreadsheet.
          </h2>
          <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
            {DATA_CONTROLS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-[14px] border border-[#E5E5EA] bg-[#FFFFFF] p-5"
                >
                  <Icon
                    size={22}
                    weight="regular"
                    aria-hidden="true"
                    className="text-[#007AFF]"
                  />
                  <h3 className="mt-3 text-base font-semibold text-[#1D1D1F]">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#6E6E73]">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Closing CTA Band (#1D1D1F) */}
      <section className="bg-[#1D1D1F] py-14 text-[#FFFFFF] sm:py-16">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6">
          <div className="max-w-xl">
            <h2 className="text-2xl font-bold tracking-tight text-[#FFFFFF] sm:text-3xl">
              Siap ubah Google Sheets usaha Anda menjadi bot booking Telegram?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#AAAAAA]">
              Buat workspace baru, hubungkan spreadsheet Anda, dan uji percakapan booking langsung di Simulasi Chat.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/register"
              className="inline-flex min-h-[46px] items-center justify-center rounded-[10px] bg-[#FFFFFF] px-5 py-2.5 text-sm font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors"
            >
              Mulai Gratis
            </Link>
            <Link
              href="/login"
              className="inline-flex min-h-[46px] items-center justify-center rounded-[10px] border border-[#FFFFFF]/30 px-5 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#FFFFFF]/10 transition-colors"
            >
              Masuk
            </Link>
          </div>
        </div>
      </section>

      {/* Footer Minimal (#FFFFFF) */}
      <footer className="border-t border-[#E5E5EA] bg-[#FFFFFF] py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex h-7 w-7 items-center justify-center rounded-[7px] bg-[#1D1D1F] text-[11px] font-bold text-[#FFFFFF]"
            >
              BP
            </span>
            <span className="text-sm font-bold text-[#1D1D1F]">BPAI Agent</span>
            <span className="text-xs text-[#6E6E73]">
              Platform bot booking Telegram berbasis Google Sheets.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-[#6E6E73]">
            <a href="#cara-kerja" className="hover:text-[#1D1D1F]">
              Cara Kerja
            </a>
            <a href="#fitur" className="hover:text-[#1D1D1F]">
              Fitur
            </a>
            <a href="#studi-kasus" className="hover:text-[#1D1D1F]">
              Studi Kasus
            </a>
            <Link href="/login" className="hover:text-[#1D1D1F]">
              Masuk
            </Link>
            <Link href="/register" className="font-semibold text-[#0066D6] hover:underline">
              Mulai Gratis
            </Link>
          </div>
        </div>
      </footer>
    </>
  );
}