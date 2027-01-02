"use client";

import React, { useRef } from "react";
import Image from "next/image";
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import { CheckCircle, PaperPlaneTilt, Table } from "@phosphor-icons/react";

export function AppleScrollShowcase() {
  const reduced = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end end"],
  });

  // Gerakan zoom-in -> zoom-out mulus bergaya halaman produk Apple
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 110,
    damping: 26,
    mass: 0.45,
  });

  // Bingkai mulai zoomed-in (1.15) lalu zoom-out mulus ke 1.0 dengan sudut membulat
  const frameScale = useTransform(
    smoothProgress,
    [0, 0.72, 1],
    reduced ? [1, 1, 1] : [1.15, 1, 0.99]
  );
  const frameRadius = useTransform(
    smoothProgress,
    [0, 0.72],
    reduced ? [24, 24] : [4, 24]
  );
  // Foto di dalam ikut zoom-out halus (double-depth Apple editorial)
  const imageScale = useTransform(
    smoothProgress,
    [0, 0.8],
    reduced ? [1, 1] : [1.1, 1]
  );

  const headerOpacity = useTransform(
    smoothProgress,
    [0.08, 0.5],
    reduced ? [1, 1] : [0, 1]
  );
  const headerY = useTransform(
    smoothProgress,
    [0.08, 0.5],
    reduced ? [0, 0] : [18, 0]
  );
  const overlayOpacity = useTransform(
    smoothProgress,
    [0.36, 0.76],
    reduced ? [1, 1] : [0, 1]
  );
  const overlayY = useTransform(
    smoothProgress,
    [0.36, 0.76],
    reduced ? [0, 0] : [14, 0]
  );

  return (
    <section
      ref={containerRef}
      aria-label="Otomasi tenang untuk operasional UMKM"
      className={reduced ? "bg-[#FFFFFF] py-16 lg:py-24" : "relative bg-[#FFFFFF] lg:h-[165vh]"}
    >
      <div
        className={
          reduced
            ? "mx-auto max-w-[1200px] px-4 lg:px-6"
            : "flex flex-col justify-center overflow-hidden py-16 lg:sticky lg:top-0 lg:h-screen lg:py-0"
        }
      >
        <div className="mx-auto flex w-full max-w-[1140px] flex-col items-center gap-6 px-4 lg:px-6">
          {/* Judul muncul halus saat foto mulai zoom-out */}
          <motion.div
            style={{ opacity: headerOpacity, y: headerY }}
            className="mx-auto flex max-w-[700px] flex-col gap-1.5 text-center"
          >
            <p className="font-mono text-xs font-medium uppercase tracking-widest text-[#0066D6]">
              BEKERJA TENANG DI BALIK LAYAR
            </p>
            <h2 className="text-2xl font-semibold tracking-tight text-[#1D1D1F] sm:text-3xl">
              Meja kerja tetap tenang. Jadwal booking tetap terisi otomatis.
            </h2>
          </motion.div>

          {/* Bingkai Foto Minimalis Apple dengan Efek Zoom-In -> Zoom-Out */}
          <motion.div
            style={{
              scale: frameScale,
              borderRadius: frameRadius,
            }}
            className="relative aspect-[16/9] w-full max-h-[66vh] overflow-hidden border border-[#E5E5EA] bg-[#F5F5F7] shadow-[0_24px_64px_rgba(29,29,31,0.12)] will-change-transform"
          >
            <motion.div
              style={{ scale: imageScale }}
              className="relative h-full w-full will-change-transform"
            >
              <Image
                src="/images/umkm-editorial.jpg"
                alt="Meja kerja minimalis dengan laptop dan ponsel di bawah cahaya pagi yang tenang"
                fill
                sizes="(max-width: 1140px) 100vw, 1140px"
                className="object-cover object-center"
                priority={false}
              />
            </motion.div>

            {/* Overlay Frosted Glass di ruang kosong sebelah kiri (tidak menutupi laptop & HP di kanan) */}
            <motion.div
              style={{ opacity: overlayOpacity, y: overlayY }}
              className="absolute left-4 top-4 flex max-w-[340px] flex-col gap-3 sm:left-8 sm:top-8 sm:max-w-[390px]"
            >
              <div className="rounded-[16px] border border-[#FFFFFF]/70 bg-[#FFFFFF]/82 p-4 text-left shadow-[0_12px_32px_rgba(29,29,31,0.08)] backdrop-blur-md sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D1D1F]">
                    <span className="flex h-6 w-6 items-center justify-center rounded-[7px] bg-[#E8F2FF] text-[#0066D6]">
                      <PaperPlaneTilt size={13} weight="fill" aria-hidden="true" />
                    </span>
                    <span>Booking Baru · Telegram</span>
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF5EE] px-2 py-0.5 text-[10px] font-semibold text-[#1B7A32]">
                    <CheckCircle size={11} weight="fill" aria-hidden="true" />
                    <span>Tercatat</span>
                  </span>
                </div>

                <p className="mt-2.5 text-sm font-semibold leading-snug text-[#1D1D1F]">
                  Raka Pratama memesan PS5-01 untuk 2 jam (19:00 - 21:00 WIB).
                </p>

                <div className="mt-3 flex items-center justify-between gap-2 rounded-[10px] border border-[#E5E5EA] bg-[#F5F5F7]/90 px-3 py-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-[#1D1D1F]">
                    <Table size={13} weight="fill" className="text-[#0066D6]" aria-hidden="true" />
                    <span>Penyewaan · SW-002</span>
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-[#0066D6]">
                    Aktif
                  </span>
                </div>
              </div>
            </motion.div>
          </motion.div>

          {/* 3 Highlight Pill yang muncul setelah bingkai selesai zoom-out */}
          <motion.div
            style={{ opacity: overlayOpacity, y: overlayY }}
            className="flex flex-wrap items-center justify-center gap-2.5 text-xs text-[#6E6E73]"
          >
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1.5 font-medium text-[#1D1D1F]">
              <CheckCircle size={14} weight="fill" className="text-[#1B7A32]" aria-hidden="true" />
              <span>Pelanggan cukup chat di Telegram</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1.5 font-medium text-[#1D1D1F]">
              <CheckCircle size={14} weight="fill" className="text-[#1B7A32]" aria-hidden="true" />
              <span>Baris baru otomatis tercatat ke Google Sheets</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1.5 font-medium text-[#1D1D1F]">
              <CheckCircle size={14} weight="fill" className="text-[#1B7A32]" aria-hidden="true" />
              <span>Tanpa ubah cara kerja tim kasir</span>
            </span>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
