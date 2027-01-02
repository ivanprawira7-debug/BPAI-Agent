"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChatCircleDots,
  CheckCircle,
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
    <section
      style={{
        backgroundColor: "#1D1D1F",
        backgroundImage:
          "radial-gradient(ellipse 80% 55% at 50% 100%, rgba(0, 122, 255, 0.42) 0%, rgba(0, 102, 214, 0.18) 52%, rgba(29, 29, 31, 0) 100%), linear-gradient(180deg, #1D1D1F 0%, #1D1D1F 34%, #004799 74%, #0066D6 100%)",
      }}
      className="relative text-[#FFFFFF]"
    >
      {/* Fluted Architectural Light Bands */}
      <div
        aria-hidden="true"
        style={{
          backgroundImage:
            "repeating-linear-gradient(90deg, rgba(255, 255, 255, 0.05) 0px, rgba(255, 255, 255, 0.05) 1px, rgba(255, 255, 255, 0.015) 1px, rgba(255, 255, 255, 0.015) 28px, transparent 28px, transparent 56px)",
          WebkitMaskImage:
            "linear-gradient(180deg, transparent 18%, rgba(0, 0, 0, 0.9) 100%)",
          maskImage:
            "linear-gradient(180deg, transparent 18%, rgba(0, 0, 0, 0.9) 100%)",
        }}
        className="pointer-events-none absolute inset-0"
      />

      {/* Integrated Top Navigation Bar */}
      <header className="relative z-20">
        <div className="mx-auto flex min-h-[72px] max-w-[1200px] items-center justify-between gap-4 px-4 lg:px-6">
          <Link href="/" className="flex shrink-0 items-center gap-3">
            <span
              aria-hidden="true"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] bg-[#FFFFFF]"
            >
              <span className="h-2.5 w-2.5 rounded-[3px] border-2 border-[#1D1D1F]" />
            </span>
            <span className="text-base font-semibold tracking-tight text-[#FFFFFF]">
              BPAI Agent
            </span>
          </Link>

          <nav
            className="hidden items-center gap-6 md:flex"
            aria-label="Navigasi Halaman"
          >
            <a
              href="#cara-kerja"
              className="text-[13px] font-medium text-[#AAAAAA] transition-colors hover:text-[#FFFFFF]"
            >
              Cara Kerja
            </a>
            <a
              href="#fitur"
              className="text-[13px] font-medium text-[#AAAAAA] transition-colors hover:text-[#FFFFFF]"
            >
              Fitur
            </a>
            <a
              href="#studi-kasus"
              className="text-[13px] font-medium text-[#AAAAAA] transition-colors hover:text-[#FFFFFF]"
            >
              Studi Kasus
            </a>
            <a
              href="#kontrol-data"
              className="text-[13px] font-medium text-[#AAAAAA] transition-colors hover:text-[#FFFFFF]"
            >
              Kontrol Data
            </a>
          </nav>

          <div className="hidden shrink-0 items-center gap-4 sm:flex">
            <a
              href="/api/auth/google"
              className="py-1 text-[13px] font-medium text-[#FFFFFF] transition-colors hover:text-[#E8F2FF]"
            >
              Masuk
            </a>
            <a
              href="/api/auth/google"
              className="inline-flex h-11 items-center justify-center rounded-[10px] bg-[#FFFFFF] px-4 text-sm font-semibold text-[#1D1D1F] transition-colors hover:bg-[#E8F2FF]"
            >
              Mulai Gratis
            </a>
          </div>

          <button
            type="button"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            aria-label={mobileNavOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
            aria-expanded={mobileNavOpen}
            className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] border border-[#FFFFFF]/20 bg-[#FFFFFF]/10 text-[#FFFFFF] hover:bg-[#FFFFFF]/20 md:hidden"
          >
            {mobileNavOpen ? (
              <X size={20} weight="bold" aria-hidden="true" />
            ) : (
              <List size={20} weight="bold" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Mobile Dropdown Menu */}
        {mobileNavOpen && (
          <div className="flex flex-col gap-3 border-t border-[#3A3A3D] bg-[#1D1D1F] px-4 py-4 md:hidden">
            <nav className="flex flex-col gap-1" aria-label="Menu Mobile">
              <a
                href="#cara-kerja"
                onClick={() => setMobileNavOpen(false)}
                className="flex min-h-[44px] items-center text-[13px] font-medium text-[#AAAAAA] hover:text-[#FFFFFF]"
              >
                Cara Kerja
              </a>
              <a
                href="#fitur"
                onClick={() => setMobileNavOpen(false)}
                className="flex min-h-[44px] items-center text-[13px] font-medium text-[#AAAAAA] hover:text-[#FFFFFF]"
              >
                Fitur
              </a>
              <a
                href="#studi-kasus"
                onClick={() => setMobileNavOpen(false)}
                className="flex min-h-[44px] items-center text-[13px] font-medium text-[#AAAAAA] hover:text-[#FFFFFF]"
              >
                Studi Kasus
              </a>
              <a
                href="#kontrol-data"
                onClick={() => setMobileNavOpen(false)}
                className="flex min-h-[44px] items-center text-[13px] font-medium text-[#AAAAAA] hover:text-[#FFFFFF]"
              >
                Kontrol Data
              </a>
            </nav>
            <div className="flex flex-col gap-2 border-t border-[#3A3A3D] pt-3 sm:hidden">
              <a
                href="/api/auth/google"
                className="inline-flex h-11 items-center justify-center rounded-[10px] border border-[#3A3A3D] px-4 text-[13px] font-medium text-[#FFFFFF]"
              >
                Masuk
              </a>
              <a
                href="/api/auth/google"
                className="inline-flex h-11 items-center justify-center rounded-[10px] bg-[#FFFFFF] px-4 text-sm font-semibold text-[#1D1D1F]"
              >
                Mulai Gratis
              </a>
            </div>
          </div>
        )}
      </header>

      {/* Centered Hero Header & 3 Staggered Cards */}
      <div className="relative z-10 mx-auto max-w-[1200px] px-4 pb-16 pt-12 lg:px-6 lg:pb-24 lg:pt-16">
        <div className="relative mx-auto flex max-w-[820px] flex-col items-center gap-5 text-center">
          <svg
            className="pointer-events-none absolute -left-8 -top-4 hidden h-44 w-56 sm:block"
            viewBox="0 0 220 180"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M190 22 C 95 6, 22 48, 18 112 C 15 152, 58 170, 118 164"
              stroke="#8AC4FF"
              strokeOpacity="0.3"
              strokeWidth="1"
              strokeDasharray="5 5"
            />
          </svg>
          <div className="relative z-10 flex flex-col gap-4">
            <h1 className="text-3xl tracking-tight text-[#FFFFFF] sm:text-4xl lg:text-[52px] lg:leading-tight">
              <span className="block">
                <span className="font-normal text-[#E8F2FF]">Ubah </span>
                <span className="font-bold text-[#FFFFFF]">Google Sheets</span>
                <span
                  aria-hidden="true"
                  className="ml-2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#007AFF] align-middle text-[#FFFFFF] lg:h-10 lg:w-10"
                >
                  <Table size={20} weight="fill" />
                </span>
              </span>
              <span className="mt-1 block">
                <span className="font-bold text-[#FFFFFF]">Jadi Bot Booking </span>
                <span className="font-bold text-[#8AC4FF]">Telegram.</span>
                <span
                  aria-hidden="true"
                  className="ml-2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#FFFFFF] align-middle text-[#0066D6] lg:h-10 lg:w-10"
                >
                  <PaperPlaneTilt size={20} weight="fill" />
                </span>
              </span>
            </h1>

            <p className="mx-auto max-w-[660px] text-sm leading-relaxed text-[#AAAAAA] sm:text-base">
              Hubungkan spreadsheet usaha yang sudah kamu pakai, setujui struktur kolomnya, lalu aktifkan asisten chat pelanggan tanpa membuat server sendiri.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <a
              href="/api/auth/google"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-[10px] bg-[#FFFFFF] px-5 text-sm font-semibold text-[#1D1D1F] transition-colors hover:bg-[#E8F2FF]"
            >
              <span>Hubungkan Google Sheets</span>
              <ArrowRight size={17} weight="bold" aria-hidden="true" />
            </a>
            <a
              href="#studi-kasus"
              className="inline-flex h-12 items-center justify-center rounded-[10px] border border-[#AAAAAA]/40 px-5 text-sm font-semibold text-[#FFFFFF] transition-colors hover:bg-[#FFFFFF]/10"
            >
              Lihat Studi Kasus
            </a>
          </div>
        </div>

        {/* Three Staggered Product Showcase Cards (Bridging Hero into #F5F5F7 Section) */}
        <div className="relative z-20 mx-auto -mb-28 mt-14 grid max-w-[1100px] grid-cols-1 items-center gap-4 lg:-mb-40 lg:mt-16 lg:grid-cols-[1fr_1.18fr_1fr]">
          {/* Left Card: Google Sheets Table Preview */}
          <article className="flex flex-col gap-3 rounded-[16px] border border-[#E5E5EA] bg-[#FFFFFF] p-5 text-left text-[#1D1D1F] shadow-[0_14px_36px_rgba(29,29,31,0.10)] lg:mt-8">
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#E8F2FF] text-[#007AFF]"
                >
                  <Table size={20} weight="regular" />
                </span>
                <span className="truncate text-sm font-semibold text-[#1D1D1F]">
                  Rental_PS_Database
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <code className="rounded-[6px] bg-[#E8F2FF] px-2 py-1 font-mono text-xs font-medium text-[#0066D6]">
                  Data_PS
                </code>
                <code className="rounded-[6px] bg-[#F5F5F7] px-2 py-1 font-mono text-xs font-medium text-[#6E6E73]">
                  Pelanggan
                </code>
                <code className="rounded-[6px] bg-[#F5F5F7] px-2 py-1 font-mono text-xs font-medium text-[#6E6E73]">
                  Penyewaan
                </code>
              </div>
            </div>

            <div className="overflow-hidden rounded-[12px] border border-[#E5E5EA]">
              <table className="w-full border-collapse text-left">
                <tbody className="divide-y divide-[#E5E5EA]">
                  <tr>
                    <td className="px-3 py-2 font-mono text-xs font-medium text-[#1D1D1F]">
                      PS5-01
                    </td>
                    <td className="px-3 py-2 text-xs font-medium text-[#1B7A32]">
                      Tersedia
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right text-[13px] text-[#6E6E73]">
                      Rp15.000/jam
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-mono text-xs font-medium text-[#1D1D1F]">
                      PS5-02
                    </td>
                    <td className="px-3 py-2 text-xs font-medium text-[#1B7A32]">
                      Tersedia
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right text-[13px] text-[#6E6E73]">
                      Rp15.000/jam
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-mono text-xs font-medium text-[#1D1D1F]">
                      PS4-03
                    </td>
                    <td className="px-3 py-2 text-xs font-medium text-[#B25000]">
                      Disewa
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right text-[13px] text-[#6E6E73]">
                      Rp10.000/jam
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </article>

          {/* Center Prominent Card: Simulasi Bot Telegram */}
          <article className="flex flex-col gap-4 rounded-[18px] border border-[#E5E5EA] bg-[#FFFFFF] p-6 text-left text-[#1D1D1F] shadow-[0_14px_36px_rgba(29,29,31,0.10)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E5EA] pb-3">
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#E8F2FF] text-[#007AFF]"
                >
                  <ChatCircleDots size={20} weight="regular" />
                </span>
                <span className="text-base font-semibold text-[#1D1D1F]">
                  Simulasi Bot Telegram
                </span>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF5EE] px-3 py-1 text-xs font-medium text-[#1B7A32]">
                <CheckCircle size={14} weight="fill" aria-hidden="true" />
                <span>Terhubung ke Sheets</span>
              </span>
            </div>

            <div className="flex flex-col gap-3">
              <div className="max-w-[88%] self-end rounded-[14px] bg-[#0066D6] px-4 py-3 text-[#FFFFFF]">
                <p className="text-[13px]">Malam ini jam 19:00 ada PS5 kosong?</p>
              </div>

              <div className="self-start">
                <code className="inline-flex items-center gap-1 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1 font-mono text-xs font-medium text-[#1D1D1F]">
                  check_availability -&gt; Data_PS (2 unit)
                </code>
              </div>

              <div className="max-w-[94%] self-start rounded-[14px] bg-[#F5F5F7] px-4 py-3 text-[#1D1D1F]">
                <p className="text-[13px] leading-relaxed">
                  Halo! Jam 19:00 WIB ada 2 unit PS5 tersedia di Rental PS Nusantara. Mau booking berapa jam?
                </p>
              </div>
            </div>
          </article>

          {/* Right Card: Solid Dark Charcoal Booking Sync Summary */}
          <article className="flex flex-col gap-3 rounded-[16px] border border-[#3A3A3D] bg-[#1D1D1F] p-5 text-left text-[#FFFFFF] shadow-[0_14px_36px_rgba(29,29,31,0.10)] lg:mt-8">
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#2A2A2D] text-[#007AFF]"
              >
                <PaperPlaneTilt size={20} weight="regular" />
              </span>
              <span className="text-sm font-semibold text-[#FFFFFF]">
                Otomatis Tercatat ke Sheets
              </span>
            </div>

            <div>
              <code className="inline-block rounded-[6px] border border-[#3A3A3D] bg-[#2A2A2D] px-2.5 py-1 font-mono text-xs font-medium text-[#E8F2FF]">
                create_booking -&gt; Penyewaan
              </code>
            </div>

            <dl className="divide-y divide-[#3A3A3D] text-[13px]">
              <div className="flex items-center justify-between gap-3 py-2">
                <dt className="text-[#AAAAAA]">Kode</dt>
                <dd className="font-mono text-xs font-medium text-[#FFFFFF]">SW-002</dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-2">
                <dt className="text-[#AAAAAA]">Unit</dt>
                <dd className="font-mono text-xs font-medium text-[#FFFFFF]">PS5-01</dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-2">
                <dt className="text-[#AAAAAA]">Durasi</dt>
                <dd className="text-xs font-medium text-[#FFFFFF]">2 jam (19:00 - 21:00)</dd>
              </div>
              <div className="flex items-center justify-between gap-3 pt-2">
                <dt className="text-[#AAAAAA]">Status</dt>
                <dd>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF5EE] px-3 py-1 text-xs font-medium text-[#1B7A32]">
                    <CheckCircle size={14} weight="fill" aria-hidden="true" />
                    <span>Aktif</span>
                  </span>
                </dd>
              </div>
            </dl>
          </article>
        </div>
      </div>
    </section>
  );
}