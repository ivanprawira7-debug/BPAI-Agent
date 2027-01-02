"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "framer-motion";
import {
  ArrowRight,
  List,
  PaperPlaneTilt,
  Table,
  X,
} from "@phosphor-icons/react";
import { HeroShowcaseCards } from "./HeroShowcaseCards";

const APPLE_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
const SPRING_SNAPPY = { type: "spring" as const, stiffness: 420, damping: 30 };

export function LandingHero() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const reduced = useReducedMotion();
  const heroSectionRef = useRef<HTMLElement>(null);

  // Refraksi cahaya di balik fluted glass yang mengikuti kursor secara halus tanpa re-render
  const mouseX = useMotionValue(0);
  const smoothMouseX = useSpring(mouseX, { stiffness: 75, damping: 24 });

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileNavOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  function handleHeroMouseMove(event: React.MouseEvent<HTMLElement>) {
    if (reduced || !heroSectionRef.current) return;
    const rect = heroSectionRef.current.getBoundingClientRect();
    const ratio = (event.clientX - rect.left) / rect.width - 0.5;
    mouseX.set(ratio * 110);
  }

  function handleHeroMouseLeave() {
    mouseX.set(0);
  }

  const dur = (seconds: number) => (reduced ? 0 : seconds);
  const dist = (px: number) => (reduced ? 0 : px);

  return (
    <section
      ref={heroSectionRef}
      onMouseMove={handleHeroMouseMove}
      onMouseLeave={handleHeroMouseLeave}
      style={{
        backgroundColor: "#1D1D1F",
        backgroundImage:
          "linear-gradient(180deg, #1D1D1F 0%, #1D1D1F 34%, #004799 74%, #0066D6 100%)",
      }}
      className="relative overflow-x-clip text-[#FFFFFF]"
    >
      {/* Cahaya biru refraksi di balik fluted glass */}
      <motion.div
        aria-hidden="true"
        style={{
          x: reduced ? 0 : smoothMouseX,
          backgroundImage:
            "radial-gradient(ellipse 72% 55% at 50% 100%, rgba(0, 122, 255, 0.52) 0%, rgba(0, 102, 214, 0.24) 52%, rgba(29, 29, 31, 0) 100%)",
        }}
        animate={reduced ? undefined : { opacity: [0.85, 1, 0.85] }}
        transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute -inset-x-24 inset-y-0 origin-bottom"
      />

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
          <Link href="/" className="group flex shrink-0 items-center gap-3">
            <motion.span
              aria-hidden="true"
              whileHover={reduced ? undefined : { scale: 1.08 }}
              transition={SPRING_SNAPPY}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] bg-[#FFFFFF]"
            >
              <span className="h-2.5 w-2.5 rounded-[3px] border-2 border-[#1D1D1F]" />
            </motion.span>
            <span className="text-base font-semibold tracking-tight text-[#FFFFFF]">
              BPAI Agent
            </span>
          </Link>

          <nav className="hidden items-center gap-6 md:flex" aria-label="Navigasi Halaman">
            <a href="#cara-kerja" className="text-[13px] font-medium text-[#AAAAAA] transition-colors hover:text-[#FFFFFF]">Cara Kerja</a>
            <a href="#fitur" className="text-[13px] font-medium text-[#AAAAAA] transition-colors hover:text-[#FFFFFF]">Fitur</a>
            <a href="#studi-kasus" className="text-[13px] font-medium text-[#AAAAAA] transition-colors hover:text-[#FFFFFF]">Studi Kasus</a>
            <a href="#kontrol-data" className="text-[13px] font-medium text-[#AAAAAA] transition-colors hover:text-[#FFFFFF]">Kontrol Data</a>
          </nav>

          <div className="hidden shrink-0 items-center gap-4 sm:flex">
            <a href="/api/auth/google" className="py-1 text-[13px] font-medium text-[#FFFFFF] transition-colors hover:text-[#E8F2FF]">Masuk</a>
            <motion.a
              href="/api/auth/google"
              whileHover={reduced ? undefined : { scale: 1.02 }}
              whileTap={reduced ? undefined : { scale: 0.98 }}
              transition={SPRING_SNAPPY}
              className="inline-flex h-11 items-center justify-center rounded-[10px] bg-[#FFFFFF] px-4 text-sm font-semibold text-[#1D1D1F] transition-colors hover:bg-[#E8F2FF]"
            >
              Mulai Gratis
            </motion.a>
          </div>

          <button
            type="button"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            aria-label={mobileNavOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
            aria-expanded={mobileNavOpen}
            className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] border border-[#FFFFFF]/20 bg-[#FFFFFF]/10 text-[#FFFFFF] hover:bg-[#FFFFFF]/20 md:hidden"
          >
            {mobileNavOpen ? <X size={20} weight="bold" aria-hidden="true" /> : <List size={20} weight="bold" aria-hidden="true" />}
          </button>
        </div>

        <AnimatePresence>
          {mobileNavOpen && (
            <motion.div
              initial={{ opacity: 0, y: dist(-8) }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: dist(-8) }}
              transition={{ duration: dur(0.18), ease: APPLE_EASE }}
              className="flex flex-col gap-3 border-t border-[#3A3A3D] bg-[#1D1D1F] px-4 py-4 md:hidden"
            >
              <nav className="flex flex-col gap-1" aria-label="Menu Mobile">
                <a href="#cara-kerja" onClick={() => setMobileNavOpen(false)} className="flex min-h-[44px] items-center text-[13px] font-medium text-[#AAAAAA] hover:text-[#FFFFFF]">Cara Kerja</a>
                <a href="#fitur" onClick={() => setMobileNavOpen(false)} className="flex min-h-[44px] items-center text-[13px] font-medium text-[#AAAAAA] hover:text-[#FFFFFF]">Fitur</a>
                <a href="#studi-kasus" onClick={() => setMobileNavOpen(false)} className="flex min-h-[44px] items-center text-[13px] font-medium text-[#AAAAAA] hover:text-[#FFFFFF]">Studi Kasus</a>
                <a href="#kontrol-data" onClick={() => setMobileNavOpen(false)} className="flex min-h-[44px] items-center text-[13px] font-medium text-[#AAAAAA] hover:text-[#FFFFFF]">Kontrol Data</a>
              </nav>
              <div className="flex flex-col gap-2 border-t border-[#3A3A3D] pt-3 sm:hidden">
                <a href="/api/auth/google" className="inline-flex h-11 items-center justify-center rounded-[10px] border border-[#3A3A3D] px-4 text-[13px] font-medium text-[#FFFFFF]">Masuk</a>
                <a href="/api/auth/google" className="inline-flex h-11 items-center justify-center rounded-[10px] bg-[#FFFFFF] px-4 text-sm font-semibold text-[#1D1D1F]">Mulai Gratis</a>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Centered Hero Header & 3 Synchronized Showcase Cards */}
      <div className="relative z-10 mx-auto max-w-[1200px] px-4 pb-16 pt-12 lg:px-6 lg:pb-24 lg:pt-16">
        <div className="relative mx-auto flex max-w-[820px] flex-col items-center gap-5 text-center">
          {/* Garis lengkung arsitektural + titik sinyal yang menyusuri kurva */}
          <svg
            className="pointer-events-none absolute -left-8 -top-4 hidden h-44 w-56 sm:block"
            viewBox="0 0 220 180"
            fill="none"
            aria-hidden="true"
          >
            <motion.path
              d="M190 22 C 95 6, 22 48, 18 112 C 15 152, 58 170, 118 164"
              stroke="#8AC4FF"
              strokeOpacity="0.38"
              strokeWidth="1.2"
              strokeDasharray="5 5"
              initial={{ pathLength: reduced ? 1 : 0, opacity: reduced ? 1 : 0 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: dur(1.1), delay: dur(0.1), ease: APPLE_EASE }}
            />
            {!reduced && (
              <circle r="2.5" fill="#8AC4FF" opacity="0.85">
                <animateMotion
                  dur="5.5s"
                  repeatCount="indefinite"
                  path="M190 22 C 95 6, 22 48, 18 112 C 15 152, 58 170, 118 164"
                />
              </circle>
            )}
          </svg>

          <div className="relative z-10 flex flex-col gap-4">
            {/* Clip-Mask Architectural Headline Reveal */}
            <h1 className="text-3xl tracking-tight text-[#FFFFFF] sm:text-4xl lg:text-[52px] lg:leading-tight">
              <span className="block overflow-hidden pb-1">
                <motion.span
                  initial={{ y: reduced ? 0 : "105%", opacity: reduced ? 1 : 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ duration: dur(0.65), ease: APPLE_EASE }}
                  className="inline-block"
                >
                  <span className="font-normal text-[#E8F2FF]">Ubah </span>
                  <span className="font-bold text-[#FFFFFF]">Google Sheets</span>
                  <motion.span
                    aria-hidden="true"
                    initial={{ scale: reduced ? 1 : 0.65, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    whileHover={reduced ? undefined : { scale: 1.12, rotate: -6 }}
                    transition={{ ...SPRING_SNAPPY, delay: dur(0.28) }}
                    className="ml-2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#007AFF] align-middle text-[#FFFFFF] lg:h-10 lg:w-10"
                  >
                    <Table size={20} weight="fill" />
                  </motion.span>
                </motion.span>
              </span>

              <span className="mt-0.5 block overflow-hidden pb-1">
                <motion.span
                  initial={{ y: reduced ? 0 : "105%", opacity: reduced ? 1 : 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ duration: dur(0.65), delay: dur(0.1), ease: APPLE_EASE }}
                  className="inline-block"
                >
                  <span className="font-bold text-[#FFFFFF]">Jadi Bot Booking </span>
                  <span className="font-bold text-[#8AC4FF]">Telegram.</span>
                  <motion.span
                    aria-hidden="true"
                    initial={{ scale: reduced ? 1 : 0.65, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    whileHover={reduced ? undefined : { scale: 1.12, rotate: 8 }}
                    transition={{ ...SPRING_SNAPPY, delay: dur(0.38) }}
                    className="ml-2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#FFFFFF] align-middle text-[#0066D6] lg:h-10 lg:w-10"
                  >
                    <PaperPlaneTilt size={20} weight="fill" />
                  </motion.span>
                </motion.span>
              </span>
            </h1>

            <motion.p
              initial={{ opacity: 0, y: dist(10) }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: dur(0.5), delay: dur(0.22), ease: APPLE_EASE }}
              className="mx-auto max-w-[660px] text-sm leading-relaxed text-[#AAAAAA] sm:text-base"
            >
              Hubungkan spreadsheet usaha yang sudah kamu pakai, setujui struktur kolomnya, lalu aktifkan asisten chat pelanggan tanpa membuat server sendiri.
            </motion.p>
          </div>

          <motion.div
            initial={{ opacity: 0, y: dist(10) }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: dur(0.5), delay: dur(0.3), ease: APPLE_EASE }}
            className="relative z-10 flex flex-wrap items-center justify-center gap-3"
          >
            <motion.a
              href="/api/auth/google"
              whileHover={reduced ? undefined : { y: -2 }}
              whileTap={reduced ? undefined : { scale: 0.98 }}
              transition={SPRING_SNAPPY}
              className="group inline-flex h-12 items-center justify-center gap-2 rounded-[10px] bg-[#FFFFFF] px-5 text-sm font-semibold text-[#1D1D1F] transition-colors hover:bg-[#E8F2FF]"
            >
              <span>Hubungkan Google Sheets</span>
              <ArrowRight size={17} weight="bold" aria-hidden="true" className="transition-transform duration-150 group-hover:translate-x-1" />
            </motion.a>
            <motion.a
              href="#studi-kasus"
              whileHover={reduced ? undefined : { y: -2 }}
              whileTap={reduced ? undefined : { scale: 0.98 }}
              transition={SPRING_SNAPPY}
              className="inline-flex h-12 items-center justify-center rounded-[10px] border border-[#AAAAAA]/40 px-5 text-sm font-semibold text-[#FFFFFF] transition-colors hover:bg-[#FFFFFF]/10"
            >
              Lihat Studi Kasus
            </motion.a>
          </motion.div>
        </div>

        <HeroShowcaseCards />
      </div>
    </section>
  );
}
