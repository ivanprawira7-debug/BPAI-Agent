"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowsClockwise,
  CheckCircle,
  Clock,
  FileXls,
  List,
  PaperPlaneTilt,
  Table,
  X,
} from "@phosphor-icons/react";

export function LandingHero() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileNavOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <div className="relative overflow-hidden">
      <div
        style={{
          backgroundImage:
            "repeating-linear-gradient(90deg, rgba(255,255,255,0.045) 0px, rgba(255,255,255,0.045) 1px, transparent 1px, transparent 48px), linear-gradient(155deg, #1D1D1F 0%, #15253E 56%, #0066D6 100%)",
        }}
        className="text-[#FFFFFF]"
      >
        {/* Navbar Transparan Menyatu */}
        <header className="mx-auto flex h-[76px] max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-[#FFFFFF]"
          >
            <span
              aria-hidden="true"
              className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#FFFFFF] text-xs font-bold tracking-tight text-[#1D1D1F]"
            >
              BP
            </span>
            <span className="text-base font-bold tracking-tight text-[#FFFFFF]">
              BPAI Agent
            </span>
          </Link>

          <nav
            aria-label="Navigasi beranda"
            className="hidden items-center gap-7 md:flex"
          >
            <a
              href="#cara-kerja"
              className="text-sm font-medium text-[#E8F2FF] hover:text-[#FFFFFF] transition-colors"
            >
              Cara Kerja
            </a>
            <a
              href="#fitur"
              className="text-sm font-medium text-[#E8F2FF] hover:text-[#FFFFFF] transition-colors"
            >
              Fitur
            </a>
            <a
              href="#studi-kasus"
              className="text-sm font-medium text-[#E8F2FF] hover:text-[#FFFFFF] transition-colors"
            >
              Studi Kasus
            </a>
            <a
              href="#kontrol-data"
              className="text-sm font-medium text-[#E8F2FF] hover:text-[#FFFFFF] transition-colors"
            >
              Kontrol Data
            </a>
          </nav>

          <div className="hidden items-center gap-2.5 md:flex">
            <a
              href="/api/auth/google"
              className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] px-4 text-sm font-semibold text-[#FFFFFF] hover:bg-[#FFFFFF]/10 transition-colors"
            >
              Masuk
            </a>
            <a
              href="/api/auth/google"
              className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] bg-[#FFFFFF] px-4 text-sm font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors"
            >
              Mulai Gratis
            </a>
          </div>

          <button
            type="button"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            aria-expanded={mobileNavOpen}
            aria-label={mobileNavOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[10px] border border-[#FFFFFF]/25 px-3 text-sm font-medium text-[#FFFFFF] md:hidden"
          >
            {mobileNavOpen ? (
              <X size={18} weight="bold" aria-hidden="true" />
            ) : (
              <List size={18} weight="bold" aria-hidden="true" />
            )}
            <span>Menu</span>
          </button>
        </header>

        {/* Menu Mobile Dropdown */}
        {mobileNavOpen && (
          <div className="border-t border-[#FFFFFF]/15 bg-[#1D1D1F]/95 px-4 py-4 md:hidden">
            <nav aria-label="Navigasi mobile" className="flex flex-col gap-1">
              <a
                href="#cara-kerja"
                onClick={() => setMobileNavOpen(false)}
                className="flex min-h-[44px] items-center rounded-[10px] px-3 text-sm font-medium text-[#E8F2FF] hover:bg-[#FFFFFF]/10"
              >
                Cara Kerja
              </a>
              <a
                href="#fitur"
                onClick={() => setMobileNavOpen(false)}
                className="flex min-h-[44px] items-center rounded-[10px] px-3 text-sm font-medium text-[#E8F2FF] hover:bg-[#FFFFFF]/10"
              >
                Fitur
              </a>
              <a
                href="#studi-kasus"
                onClick={() => setMobileNavOpen(false)}
                className="flex min-h-[44px] items-center rounded-[10px] px-3 text-sm font-medium text-[#E8F2FF] hover:bg-[#FFFFFF]/10"
              >
                Studi Kasus
              </a>
              <a
                href="#kontrol-data"
                onClick={() => setMobileNavOpen(false)}
                className="flex min-h-[44px] items-center rounded-[10px] px-3 text-sm font-medium text-[#E8F2FF] hover:bg-[#FFFFFF]/10"
              >
                Kontrol Data
              </a>
            </nav>
            <div className="mt-3 flex flex-col gap-2 border-t border-[#FFFFFF]/15 pt-3">
              <a
                href="/api/auth/google"
                className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] border border-[#FFFFFF]/25 px-4 text-sm font-semibold text-[#FFFFFF]"
              >
                Masuk
              </a>
              <a
                href="/api/auth/google"
                className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] bg-[#FFFFFF] px-4 text-sm font-semibold text-[#1D1D1F]"
              >
                Mulai Gratis
              </a>
            </div>
          </div>
        )}

        {/* Konten Hero */}
        <div className="mx-auto max-w-6xl px-4 pb-12 pt-10 text-center sm:px-6 sm:pt-14">
          <h1 className="mx-auto max-w-4xl text-3xl leading-[1.15] tracking-tight sm:text-5xl lg:text-[52px]">
            <span className="block">
              <span className="font-normal text-[#E8F2FF]">Ubah </span>
              <span className="font-bold text-[#FFFFFF]">Google Sheets</span>
              <span
                aria-hidden="true"
                className="ml-2.5 inline-flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full bg-[#007AFF] text-[#FFFFFF] align-middle"
              >
                <Table size={20} weight="fill" />
              </span>
            </span>
            <span className="mt-1.5 block">
              <span className="font-bold text-[#FFFFFF]">Jadi Bot Booking </span>
              <span className="font-bold text-[#8AC4FF]">Telegram.</span>
              <span
                aria-hidden="true"
                className="ml-2.5 inline-flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full bg-[#FFFFFF] text-[#1D1D1F] align-middle"
              >
                <PaperPlaneTilt size={20} weight="fill" />
              </span>
            </span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-[#E8F2FF]/85 sm:text-base">
            BPAI Agent menghubungkan spreadsheet operasional UMKM ke bot Telegram yang mengecek ketersediaan unit, menghitung tarif, dan mencatat transaksi booking secara otomatis.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <a
              href="/api/auth/google"
              className="inline-flex min-h-[46px] items-center justify-center rounded-[10px] bg-[#FFFFFF] px-5 py-2.5 text-sm font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors"
            >
              Hubungkan Google Sheets
            </a>
            <a
              href="#studi-kasus"
              className="inline-flex min-h-[46px] items-center justify-center rounded-[10px] border border-[#FFFFFF]/30 bg-[#1D1D1F]/40 px-5 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#1D1D1F]/70 transition-colors"
            >
              Lihat Studi Kasus
            </a>
          </div>
        </div>

        {/* 3 Kartu Pratinjau Produk Bertingkat menjembatani Hero Gelap ke #F5F5F7 */}
        <div className="relative pt-4">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-[#F5F5F7]"
          />
          <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-end gap-4 px-4 pb-6 sm:px-6 lg:grid-cols-12">
            {/* Kartu Kiri: Mini Tabel Rental_PS_Database */}
            <div className="rounded-[16px] border border-[#E5E5EA] bg-[#FFFFFF] p-4 text-left text-[#1D1D1F] shadow-sm lg:col-span-4">
              <div className="flex items-center justify-between gap-2 border-b border-[#E5E5EA] pb-3">
                <div className="flex items-center gap-2 min-w-0">
                  <FileXls size={18} weight="fill" aria-hidden="true" className="shrink-0 text-[#1B7A32]" />
                  <span className="truncate font-mono text-xs font-semibold text-[#1D1D1F]">
                    Rental_PS_Database
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 rounded-[8px] bg-[#EBF7EE] px-2 py-0.5 text-[11px] font-semibold text-[#1B7A32]">
                  <CheckCircle size={12} weight="fill" aria-hidden="true" />
                  <span>Sinkron</span>
                </span>
              </div>
              <table className="mt-3 w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E5E5EA] text-[#6E6E73]">
                    <th className="pb-2 text-left font-medium">Tab Sheet</th>
                    <th className="pb-2 text-left font-medium">Kunci</th>
                    <th className="pb-2 text-right font-medium">Isi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5EA]">
                  <tr>
                    <td className="py-2 font-mono font-semibold text-[#1D1D1F]">Data_PS</td>
                    <td className="py-2 font-mono text-[#6E6E73]">unit_id</td>
                    <td className="py-2 text-right text-[#1D1D1F]">4 unit</td>
                  </tr>
                  <tr>
                    <td className="py-2 font-mono font-semibold text-[#1D1D1F]">Pelanggan</td>
                    <td className="py-2 font-mono text-[#6E6E73]">pelanggan_id</td>
                    <td className="py-2 text-right text-[#1D1D1F]">5 member</td>
                  </tr>
                  <tr>
                    <td className="py-2 font-mono font-semibold text-[#0066D6]">Penyewaan</td>
                    <td className="py-2 font-mono text-[#6E6E73]">sewa_id</td>
                    <td className="py-2 text-right text-[#1D1D1F]">3 baris</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Kartu Tengah (Paling Tinggi): Pratinjau Chat Telegram */}
            <div className="rounded-[16px] border border-[#E5E5EA] bg-[#FFFFFF] p-5 text-left text-[#1D1D1F] shadow-sm lg:col-span-4 lg:-mt-6">
              <div className="flex items-center justify-between gap-2 border-b border-[#E5E5EA] pb-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    aria-hidden="true"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E8F2FF] text-[#007AFF]"
                  >
                    <PaperPlaneTilt size={16} weight="fill" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[#1D1D1F]">
                      Rental PS Nusantara
                    </p>
                    <p className="truncate font-mono text-[11px] text-[#6E6E73]">
                      @RentalPSNusantaraBot
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-[8px] bg-[#EBF7EE] px-2 py-0.5 text-[11px] font-semibold text-[#1B7A32]">
                  <CheckCircle size={12} weight="fill" aria-hidden="true" />
                  <span>Aktif</span>
                </span>
              </div>

              <div className="mt-3.5 flex flex-col gap-3">
                <div className="self-end max-w-[90%] rounded-[12px] bg-[#0066D6] px-3.5 py-2.5 text-xs leading-relaxed text-[#FFFFFF]">
                  Min, PS5 buat jam 20:30 kosong? Mau sewa 2 jam atas nama Dimas Wijaya, nomor HP 0813-8821-4502.
                </div>

                <div className="inline-flex w-fit items-center gap-1.5 rounded-[8px] border border-[#C7DFFF] bg-[#E8F2FF] px-2.5 py-1 font-mono text-[11px] font-medium text-[#0066D6]">
                  <ArrowsClockwise size={13} weight="bold" aria-hidden="true" />
                  <span>check_availability -&gt; Data_PS (2 unit)</span>
                </div>

                <div className="self-start max-w-[92%] rounded-[12px] border border-[#E5E5EA] bg-[#F5F5F7] px-3.5 py-2.5 text-xs leading-relaxed text-[#1D1D1F]">
                  Unit <span className="font-mono font-semibold">PS5-01</span> tersedia pukul 20:30 WIB selama 2 jam (total Rp30.000). Booking dicatat dengan kode <span className="font-mono font-semibold">SW-002</span>.
                </div>
              </div>
            </div>

            {/* Kartu Kanan (Gelap #1D1D1F): Konfirmasi create_booking */}
            <div className="rounded-[16px] border border-[#3A3A3C] bg-[#1D1D1F] p-4 text-left text-[#FFFFFF] shadow-sm lg:col-span-4">
              <div className="flex items-center justify-between gap-2 border-b border-[#3A3A3C] pb-3">
                <span className="font-mono text-xs font-semibold text-[#8AC4FF]">
                  create_booking -&gt; Penyewaan
                </span>
                <span className="inline-flex items-center gap-1 rounded-[8px] bg-[#EBF7EE] px-2 py-0.5 text-[11px] font-semibold text-[#1B7A32]">
                  <CheckCircle size={12} weight="fill" aria-hidden="true" />
                  <span>Aktif</span>
                </span>
              </div>

              <dl className="mt-3.5 grid grid-cols-2 gap-y-2.5 text-xs">
                <div>
                  <dt className="text-[#AAAAAA]">ID Sewa</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-[#FFFFFF]">SW-002</dd>
                </div>
                <div>
                  <dt className="text-[#AAAAAA]">Unit Konsol</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-[#FFFFFF]">PS5-01</dd>
                </div>
                <div>
                  <dt className="text-[#AAAAAA]">Durasi</dt>
                  <dd className="mt-0.5 font-semibold text-[#FFFFFF]">2 jam</dd>
                </div>
                <div>
                  <dt className="text-[#AAAAAA]">Total Tarif</dt>
                  <dd className="mt-0.5 font-semibold text-[#FFFFFF]">Rp30.000</dd>
                </div>
              </dl>

              <p className="mt-3.5 flex items-center gap-1.5 border-t border-[#3A3A3C] pt-2.5 text-[11px] text-[#AAAAAA]">
                <Clock size={13} weight="regular" aria-hidden="true" />
                <span>Tercatat ke tab Penyewaan pukul 20:31 WIB</span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
