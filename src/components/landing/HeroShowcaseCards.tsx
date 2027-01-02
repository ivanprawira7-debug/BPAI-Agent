"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import {
  ArrowCounterClockwise,
  ArrowDown,
  ArrowRight,
  ArrowsClockwise,
  ChatCircleDots,
  CheckCircle,
  PaperPlaneTilt,
  Table,
} from "@phosphor-icons/react";

const APPLE_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
const SPRING_SNAPPY = { type: "spring" as const, stiffness: 400, damping: 32 };

type HeroSheetTab = "Data_PS" | "Pelanggan" | "Penyewaan";

interface SheetRow {
  col1: string;
  col2: string;
  col2Color: string;
  col3: string;
}

function getHeroSheetRows(isBooked: boolean): Record<HeroSheetTab, SheetRow[]> {
  return {
    Data_PS: [
      {
        col1: "PS5-01",
        col2: isBooked ? "Disewa" : "Tersedia",
        col2Color: isBooked ? "text-[#B25000]" : "text-[#1B7A32]",
        col3: "Rp15.000/jam",
      },
      { col1: "PS5-02", col2: "Tersedia", col2Color: "text-[#1B7A32]", col3: "Rp15.000/jam" },
      { col1: "PS4-03", col2: "Disewa", col2Color: "text-[#B25000]", col3: "Rp10.000/jam" },
    ],
    Pelanggan: [
      { col1: "PLG-001", col2: "Raka Pratama", col2Color: "text-[#1D1D1F]", col3: "@rakapratama" },
      { col1: "PLG-002", col2: "Dimas Wijaya", col2Color: "text-[#1D1D1F]", col3: "@dimaswjy" },
      { col1: "PLG-003", col2: "Sari Wulandari", col2Color: "text-[#1D1D1F]", col3: "@sariwul" },
    ],
    Penyewaan: isBooked
      ? [
          { col1: "SW-002", col2: "Aktif", col2Color: "text-[#0066D6]", col3: "PS5-01 · 2 jam" },
          { col1: "SW-001", col2: "Aktif", col2Color: "text-[#0066D6]", col3: "PS4-03 · 3 jam" },
          { col1: "SW-003", col2: "Selesai", col2Color: "text-[#1B7A32]", col3: "PS4-04 · 2 jam" },
        ]
      : [
          { col1: "SW-001", col2: "Aktif", col2Color: "text-[#0066D6]", col3: "PS4-03 · 3 jam" },
          { col1: "SW-003", col2: "Selesai", col2Color: "text-[#1B7A32]", col3: "PS4-04 · 2 jam" },
          { col1: "SW-000", col2: "Selesai", col2Color: "text-[#1B7A32]", col3: "PS5-02 · 1 jam" },
        ],
  };
}

export function HeroShowcaseCards() {
  const [activeSheetTab, setActiveSheetTab] = useState<HeroSheetTab>("Data_PS");
  const [chatStage, setChatStage] = useState<number>(0);
  const [replaySeed, setReplaySeed] = useState<number>(0);
  const reduced = useReducedMotion();

  const showcaseRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: showcaseRef,
    offset: ["start end", "end start"],
  });

  // Parallax lembut yang terpisah dari animasi masuk kartu agar tidak pernah bentrok saat scroll/klik
  const rawCenterY = useTransform(scrollYProgress, [0, 1], reduced ? [0, 0] : [16, -20]);
  const rawSideY = useTransform(scrollYProgress, [0, 1], reduced ? [0, 0] : [6, -6]);
  const centerCardY = useSpring(rawCenterY, { stiffness: 120, damping: 26, mass: 0.5 });
  const sideCardY = useSpring(rawSideY, { stiffness: 120, damping: 26, mass: 0.5 });

  useEffect(() => {
    if (reduced) {
      const t = window.setTimeout(() => setChatStage(4), 0);
      return () => window.clearTimeout(t);
    }
    const t0 = window.setTimeout(() => setChatStage(1), 550);
    const t1 = window.setTimeout(() => setChatStage(2), 1150);
    const t2 = window.setTimeout(() => setChatStage(3), 2150);
    const t3 = window.setTimeout(() => setChatStage((prev) => (prev < 4 ? 4 : prev)), 6200);
    return () => {
      window.clearTimeout(t0);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [replaySeed, reduced]);

  function handleReplayDemo() {
    setActiveSheetTab("Data_PS");
    setChatStage(0);
    setReplaySeed((n) => n + 1);
  }

  function handleInteractiveBook() {
    setActiveSheetTab("Data_PS");
    setChatStage(4);
  }

  const isScanningSheets = chatStage === 2;
  const isBooked = chatStage >= 4;
  const sheetRows = getHeroSheetRows(isBooked)[activeSheetTab];

  const dur = (seconds: number) => (reduced ? 0 : seconds);
  const dist = (px: number) => (reduced ? 0 : px);

  return (
    <div
      ref={showcaseRef}
      className="relative z-20 mx-auto -mb-28 mt-14 grid max-w-[1100px] grid-cols-1 items-center gap-4 lg:-mb-40 lg:mt-16 lg:grid-cols-[1fr_1.18fr_1fr] lg:gap-6"
    >
      {/* Sinyal Data Halus di Celah Kiri (Tengah -> Kiri saat check_availability) */}
      {!reduced && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-[54%] left-[30.2%] z-30 hidden h-px w-[3.6%] items-center overflow-visible lg:flex"
        >
          <span className="h-px w-full bg-[#FFFFFF]/20" />
          <AnimatePresence>
            {isScanningSheets && (
              <motion.span
                key={`beam-left-${replaySeed}`}
                initial={{ right: "0%", opacity: 0 }}
                animate={{ right: ["0%", "100%", "0%"], opacity: [0, 1, 1, 0] }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.95, ease: APPLE_EASE }}
                className="absolute h-2 w-2 -translate-y-1/2 rounded-full bg-[#8AC4FF] shadow-[0_0_10px_#8AC4FF]"
              />
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Sinyal Data Halus di Celah Kanan (Tengah -> Kanan saat create_booking) */}
      {!reduced && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-[54%] right-[30.2%] z-30 hidden h-px w-[3.6%] items-center overflow-visible lg:flex"
        >
          <span className="h-px w-full bg-[#FFFFFF]/20" />
          <AnimatePresence>
            {isBooked && (
              <motion.span
                key={`beam-right-${replaySeed}`}
                initial={{ left: "0%", opacity: 0 }}
                animate={{ left: "100%", opacity: [0, 1, 1, 0] }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.7, ease: APPLE_EASE }}
                className="absolute h-2 w-2 -translate-y-1/2 rounded-full bg-[#8AC4FF] shadow-[0_0_10px_#8AC4FF]"
              />
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Left Card Wrapper (Parallax terpisah dari animasi masuk bawah) */}
      <motion.div style={{ y: sideCardY }} className="lg:mt-8">
        <motion.article
          initial={{ opacity: 0, y: dist(44) }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: dur(0.75), delay: dur(0.24), ease: APPLE_EASE }}
          className={`flex flex-col gap-3 rounded-[16px] border bg-[#FFFFFF] p-5 text-left text-[#1D1D1F] shadow-[0_14px_36px_rgba(29,29,31,0.10)] transition-[border-color,box-shadow] duration-300 ${
            isScanningSheets || isBooked ? "border-[#007AFF]" : "border-[#E5E5EA]"
          }`}
        >
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#E8F2FF] text-[#007AFF]">
                  <Table size={20} weight="regular" />
                </span>
                <span className="truncate text-sm font-semibold text-[#1D1D1F]">Rental_PS_Database</span>
              </div>
              <AnimatePresence mode="wait">
                {isScanningSheets ? (
                  <motion.span
                    key="reading"
                    initial={{ opacity: 0, y: dist(4) }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: dist(-4) }}
                    transition={{ duration: dur(0.2), ease: APPLE_EASE }}
                    className="shrink-0 rounded-full bg-[#E8F2FF] px-2 py-0.5 font-mono text-[10px] font-medium text-[#0066D6]"
                  >
                    Membaca...
                  </motion.span>
                ) : isBooked ? (
                  <motion.span
                    key="synced"
                    initial={{ opacity: 0, y: dist(4) }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: dist(-4) }}
                    transition={{ duration: dur(0.2), ease: APPLE_EASE }}
                    className="shrink-0 rounded-full bg-[#EBF5EE] px-2 py-0.5 font-mono text-[10px] font-medium text-[#1B7A32]"
                  >
                    Tersinkron
                  </motion.span>
                ) : null}
              </AnimatePresence>
            </div>

            <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Pratinjau tab Google Sheets">
              {(["Data_PS", "Pelanggan", "Penyewaan"] as const).map((tabName) => {
                const isActive = activeSheetTab === tabName;
                return (
                  <button
                    key={tabName}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveSheetTab(tabName)}
                    className={`relative inline-flex items-center gap-1 rounded-[6px] px-2.5 py-1 font-mono text-xs font-medium transition-colors ${
                      isActive ? "text-[#0066D6]" : "bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]"
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="hero-sheet-tab"
                        transition={SPRING_SNAPPY}
                        className="absolute inset-0 rounded-[6px] bg-[#E8F2FF]"
                      />
                    )}
                    <span className="relative z-10">{tabName}</span>
                    {tabName === "Penyewaan" && isBooked && (
                      <motion.span
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={SPRING_SNAPPY}
                        className="relative z-10 rounded-full bg-[#0066D6] px-1.5 text-[10px] font-semibold text-[#FFFFFF]"
                      >
                        +1
                      </motion.span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="overflow-hidden rounded-[12px] border border-[#E5E5EA]">
            <AnimatePresence mode="wait">
              <motion.table
                key={activeSheetTab}
                initial={{ opacity: 0, y: dist(6) }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: dist(-6) }}
                transition={{ duration: dur(0.2), ease: APPLE_EASE }}
                className="w-full border-collapse text-left"
              >
                <tbody className="divide-y divide-[#E5E5EA]">
                  {sheetRows.map((row) => {
                    const isRowScanning =
                      activeSheetTab === "Data_PS" &&
                      isScanningSheets &&
                      (row.col1 === "PS5-01" || row.col1 === "PS5-02");
                    const isRowMutated =
                      (activeSheetTab === "Data_PS" && isBooked && row.col1 === "PS5-01") ||
                      (activeSheetTab === "Penyewaan" && isBooked && row.col1 === "SW-002");

                    return (
                      <tr
                        key={row.col1}
                        className={`transition-colors duration-300 ${
                          isRowMutated
                            ? "bg-[#F0F7FF] ring-1 ring-inset ring-[#007AFF]"
                            : isRowScanning
                              ? "bg-[#E8F2FF] ring-1 ring-inset ring-[#007AFF]/45"
                              : "bg-[#FFFFFF]"
                        }`}
                      >
                        <td className="px-3 py-2 font-mono text-xs font-medium text-[#1D1D1F]">{row.col1}</td>
                        <td className={`px-3 py-2 text-xs font-medium ${row.col2Color}`}>
                          <AnimatePresence mode="wait">
                            <motion.span
                              key={`${row.col1}-${row.col2}`}
                              initial={{ opacity: 0, y: dist(5) }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: dist(-5) }}
                              transition={{ duration: dur(0.22), ease: APPLE_EASE }}
                              className="inline-block"
                            >
                              {row.col2}
                            </motion.span>
                          </AnimatePresence>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right text-[13px] text-[#6E6E73]">{row.col3}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </motion.table>
            </AnimatePresence>
          </div>
        </motion.article>
      </motion.div>

      {/* Konektor vertikal khusus mobile: Sheets <-> Telegram */}
      <div
        aria-hidden="true"
        className="flex items-center justify-center gap-2 py-0.5 font-mono text-[11px] text-[#E8F2FF] lg:hidden"
      >
        <ArrowDown size={14} weight="bold" className="text-[#8AC4FF]" />
        <span>check_availability -&gt; Data_PS</span>
      </div>

      {/* Center Card Wrapper (Parallax terpisah + masuk smooth dari bawah) */}
      <motion.div style={{ y: centerCardY }}>
        <motion.article
          initial={{ opacity: 0, y: dist(52) }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: dur(0.8), delay: dur(0.14), ease: APPLE_EASE }}
          className="flex flex-col gap-4 rounded-[18px] border border-[#E5E5EA] bg-[#FFFFFF] p-6 text-left text-[#1D1D1F] shadow-[0_14px_36px_rgba(29,29,31,0.10)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E5EA] pb-3">
            <div className="flex items-center gap-2">
              <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#E8F2FF] text-[#007AFF]">
                <ChatCircleDots size={20} weight="regular" />
              </span>
              <span className="text-base font-semibold text-[#1D1D1F]">Simulasi Bot Telegram</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF5EE] px-2.5 py-1 text-xs font-medium text-[#1B7A32]">
                <CheckCircle size={13} weight="fill" aria-hidden="true" />
                <span>Terhubung ke Sheets</span>
              </span>
              <button
                type="button"
                onClick={handleReplayDemo}
                aria-label="Putar ulang simulasi chat"
                title="Putar ulang simulasi"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#E5E5EA] bg-[#FFFFFF] text-[#6E6E73] transition-colors hover:bg-[#F5F5F7] hover:text-[#1D1D1F]"
              >
                <ArrowCounterClockwise size={14} weight="bold" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Slot tetap agar transisi antar-stage 0% loncatan layout */}
          <div className="flex min-h-[212px] flex-col justify-between gap-2.5">
            <div className="flex flex-col gap-2.5">
              {chatStage >= 1 && (
                <motion.div
                  key={`u1-${replaySeed}`}
                  initial={{ opacity: 0, y: dist(12) }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: dur(0.38), ease: APPLE_EASE }}
                  className="max-w-[88%] self-end rounded-[14px] bg-[#0066D6] px-4 py-2.5 text-[#FFFFFF]"
                >
                  <p className="text-[13px]">Malam ini jam 19:00 ada PS5 kosong?</p>
                </motion.div>
              )}

              {chatStage >= 2 && (
                <motion.div
                  key={`t1-${replaySeed}`}
                  initial={{ opacity: 0, y: dist(8) }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: dur(0.34), ease: APPLE_EASE }}
                  className="self-start"
                >
                  <code className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1 font-mono text-xs font-medium text-[#1D1D1F]">
                    {chatStage === 2 ? (
                      <ArrowsClockwise size={13} weight="bold" aria-hidden="true" className="animate-spin text-[#007AFF]" />
                    ) : (
                      <CheckCircle size={13} weight="fill" aria-hidden="true" className="text-[#1B7A32]" />
                    )}
                    <span>check_availability -&gt; Data_PS (2 unit)</span>
                  </code>
                </motion.div>
              )}

              <AnimatePresence mode="wait">
                {chatStage === 2 && !reduced ? (
                  <motion.div
                    key={`typing-${replaySeed}`}
                    initial={{ opacity: 0, y: dist(6) }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: dist(-4) }}
                    transition={{ duration: dur(0.2), ease: APPLE_EASE }}
                    className="flex w-fit items-center gap-1.5 rounded-[14px] bg-[#F5F5F7] px-4 py-3"
                    aria-label="Bot sedang mengetik"
                  >
                    {[0, 1, 2].map((dot) => (
                      <motion.span
                        key={dot}
                        animate={{ opacity: [0.3, 1, 0.3], y: [0, -3, 0] }}
                        transition={{ duration: 0.8, repeat: Infinity, delay: dot * 0.16 }}
                        className="h-1.5 w-1.5 rounded-full bg-[#6E6E73]"
                      />
                    ))}
                  </motion.div>
                ) : chatStage >= 3 ? (
                  <motion.div
                    key={`b1-${replaySeed}`}
                    initial={{ opacity: 0, y: dist(10) }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: dur(0.38), ease: APPLE_EASE }}
                    className="max-w-[94%] self-start rounded-[14px] bg-[#F5F5F7] px-4 py-2.5 text-[#1D1D1F]"
                  >
                    <p className="text-[13px] leading-relaxed">
                      Halo! Jam 19:00 WIB ada 2 unit PS5 tersedia di Rental PS Nusantara. Mau booking berapa jam?
                    </p>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>

            {/* Slot Bawah Stabil (min-h-[42px]) supaya klik "Coba balas" berganti mulus tanpa glitch */}
            <div className="flex min-h-[42px] items-center justify-end">
              <AnimatePresence mode="wait">
                {chatStage === 3 ? (
                  <motion.button
                    key={`cta-pill-${replaySeed}`}
                    type="button"
                    onClick={handleInteractiveBook}
                    initial={{ opacity: 0, y: dist(8) }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: dist(-6) }}
                    whileHover={reduced ? undefined : { scale: 1.02 }}
                    whileTap={reduced ? undefined : { scale: 0.98 }}
                    transition={{ duration: dur(0.22), ease: APPLE_EASE }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#0066D6] bg-[#E8F2FF] px-3.5 py-1.5 text-xs font-semibold text-[#0066D6] transition-colors hover:bg-[#0066D6] hover:text-[#FFFFFF]"
                  >
                    <span>Coba balas: Booking PS5-01 (2 jam)</span>
                    <ArrowRight size={13} weight="bold" aria-hidden="true" />
                  </motion.button>
                ) : chatStage >= 4 ? (
                  <motion.div
                    key={`u2-${replaySeed}`}
                    initial={{ opacity: 0, y: dist(8) }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: dur(0.28), ease: APPLE_EASE }}
                    className="max-w-[88%] rounded-[14px] bg-[#0066D6] px-4 py-2 text-[#FFFFFF]"
                  >
                    <p className="text-[13px]">Booking PS5-01, 2 jam ya.</p>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          </div>
        </motion.article>
      </motion.div>

      {/* Konektor vertikal khusus mobile: Telegram -> Tercatat */}
      <div
        aria-hidden="true"
        className="flex items-center justify-center gap-2 py-0.5 font-mono text-[11px] text-[#E8F2FF] lg:hidden"
      >
        <ArrowDown size={14} weight="bold" className="text-[#8AC4FF]" />
        <span>create_booking -&gt; Penyewaan</span>
      </div>

      {/* Right Card Wrapper (Parallax terpisah + masuk smooth dari bawah) */}
      <motion.div style={{ y: sideCardY }} className="lg:mt-8">
        <motion.article
          initial={{ opacity: 0, y: dist(44) }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: dur(0.75), delay: dur(0.34), ease: APPLE_EASE }}
          className={`flex flex-col gap-3 rounded-[16px] border bg-[#1D1D1F] p-5 text-left text-[#FFFFFF] shadow-[0_14px_36px_rgba(29,29,31,0.10)] transition-[border-color,box-shadow] duration-300 ${
            isBooked ? "border-[#007AFF]" : "border-[#3A3A3D]"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#2A2A2D] text-[#007AFF]">
                <PaperPlaneTilt size={20} weight="regular" />
              </span>
              <span className="truncate text-sm font-semibold text-[#FFFFFF]">Otomatis Tercatat ke Sheets</span>
            </div>
          </div>

          <div>
            <code className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#3A3A3D] bg-[#2A2A2D] px-2.5 py-1 font-mono text-xs font-medium text-[#E8F2FF]">
              {isBooked && (
                <CheckCircle size={13} weight="fill" aria-hidden="true" className="text-[#1B7A32]" />
              )}
              <span>create_booking -&gt; Penyewaan</span>
            </code>
          </div>

          <dl className="divide-y divide-[#3A3A3D] text-[13px]">
            <div className={`flex items-center justify-between gap-3 py-2 transition-opacity duration-300 ${isBooked ? "opacity-100" : "opacity-45"}`}>
              <dt className="text-[#AAAAAA]">Kode</dt>
              <dd className="font-mono text-xs font-medium text-[#FFFFFF]">
                {isBooked ? "SW-002" : "Menunggu..."}
              </dd>
            </div>
            <div className={`flex items-center justify-between gap-3 py-2 transition-opacity duration-300 ${isBooked ? "opacity-100" : "opacity-45"}`}>
              <dt className="text-[#AAAAAA]">Unit</dt>
              <dd className="font-mono text-xs font-medium text-[#FFFFFF]">
                {isBooked ? "PS5-01" : "-"}
              </dd>
            </div>
            <div className={`flex items-center justify-between gap-3 py-2 transition-opacity duration-300 ${isBooked ? "opacity-100" : "opacity-45"}`}>
              <dt className="text-[#AAAAAA]">Durasi</dt>
              <dd className="text-xs font-medium text-[#FFFFFF]">
                {isBooked ? "2 jam (19:00 - 21:00)" : "-"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 pt-2">
              <dt className="text-[#AAAAAA]">Status</dt>
              <dd>
                <AnimatePresence mode="wait">
                  {isBooked ? (
                    <motion.span
                      key="status-aktif"
                      initial={{ scale: reduced ? 1 : 0.85, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={SPRING_SNAPPY}
                      className="inline-flex items-center gap-1 rounded-full bg-[#EBF5EE] px-3 py-1 text-xs font-medium text-[#1B7A32]"
                    >
                      <CheckCircle size={14} weight="fill" aria-hidden="true" />
                      <span>Aktif</span>
                    </motion.span>
                  ) : (
                    <motion.span
                      key="status-siap"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="inline-flex items-center gap-1 rounded-full bg-[#2A2A2D] px-3 py-1 text-xs font-medium text-[#AAAAAA]"
                    >
                      <span>Siap catat</span>
                    </motion.span>
                  )}
                </AnimatePresence>
              </dd>
            </div>
          </dl>
        </motion.article>
      </motion.div>
    </div>
  );
}
