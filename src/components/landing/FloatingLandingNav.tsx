"use client";

import React, { useEffect, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
} from "framer-motion";
import { ArrowRight } from "@phosphor-icons/react";
import { cn } from "@/lib/cn";

const APPLE_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
const SPRING_SNAPPY = { type: "spring" as const, stiffness: 420, damping: 32 };

const NAV_LINKS = [
  { id: "fitur", label: "Fitur", href: "#fitur" },
  { id: "cara-kerja", label: "Cara Kerja", href: "#cara-kerja" },
  { id: "studi-kasus", label: "Studi Kasus", href: "#studi-kasus" },
  { id: "kontrol-data", label: "Kontrol Data", href: "#kontrol-data" },
] as const;

export function FloatingLandingNav() {
  const reduced = useReducedMotion();
  const { scrollY } = useScroll();
  const [visible, setVisible] = useState(false);
  const [activeId, setActiveId] = useState<string>("fitur");

  useMotionValueEvent(scrollY, "change", (latest) => {
    const shouldShow = latest > 520;
    if (shouldShow !== visible) {
      setVisible(shouldShow);
    }
  });

  useEffect(() => {
    const ids = NAV_LINKS.map((link) => link.id);
    const elements = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const intersecting = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (intersecting[0]?.target.id) {
          setActiveId(intersecting[0].target.id);
        }
      },
      {
        rootMargin: "-25% 0px -55% 0px",
        threshold: [0.1, 0.35, 0.6],
      }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  function handleScrollTop() {
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  }

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: reduced ? 0 : -20, scale: reduced ? 1 : 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: reduced ? 0 : -16, scale: reduced ? 1 : 0.98 }}
          transition={{ duration: reduced ? 0 : 0.28, ease: APPLE_EASE }}
          className="pointer-events-none fixed inset-x-0 top-4 z-40 flex justify-center px-4"
        >
          <nav
            aria-label="Navigasi cepat"
            className="pointer-events-auto flex h-14 w-full max-w-[820px] items-center justify-between gap-3 rounded-full border border-[#E5E5EA]/90 bg-[#FFFFFF]/88 px-3 backdrop-blur-md shadow-[0_10px_32px_rgba(29,29,31,0.08)]"
          >
            <button
              type="button"
              onClick={handleScrollTop}
              aria-label="Kembali ke atas halaman"
              className="flex min-h-[44px] shrink-0 items-center gap-2.5 rounded-full px-2 text-left transition-colors hover:bg-[#F5F5F7]"
            >
              <span
                aria-hidden="true"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] bg-[#1D1D1F]"
              >
                <span className="h-2.5 w-2.5 rounded-[3px] border-2 border-[#FFFFFF]" />
              </span>
              <span className="text-sm font-semibold tracking-tight text-[#1D1D1F]">
                BPAI Agent
              </span>
            </button>

            <div className="hidden items-center gap-1 md:flex">
              {NAV_LINKS.map((link) => {
                const isActive = activeId === link.id;
                return (
                  <a
                    key={link.id}
                    href={link.href}
                    onClick={() => setActiveId(link.id)}
                    className={cn(
                      "relative inline-flex min-h-[36px] items-center rounded-full px-3 text-[13px] font-medium transition-colors",
                      isActive
                        ? "text-[#0066D6]"
                        : "text-[#6E6E73] hover:text-[#1D1D1F]"
                    )}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="floating-nav-pill"
                        transition={SPRING_SNAPPY}
                        className="absolute inset-0 rounded-full bg-[#E8F2FF]"
                      />
                    )}
                    <span className="relative z-10">{link.label}</span>
                  </a>
                );
              })}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <a
                href="/api/auth/google"
                className="hidden min-h-[40px] items-center px-2.5 text-[13px] font-medium text-[#6E6E73] transition-colors hover:text-[#1D1D1F] sm:inline-flex"
              >
                Masuk
              </a>
              <motion.a
                href="/api/auth/google"
                whileHover={reduced ? undefined : { scale: 1.02 }}
                whileTap={reduced ? undefined : { scale: 0.98 }}
                transition={SPRING_SNAPPY}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#0066D6] px-4 text-[13px] font-semibold text-[#FFFFFF] transition-colors hover:bg-[#0056B8]"
              >
                <span>Mulai Gratis</span>
                <ArrowRight size={14} weight="bold" aria-hidden="true" />
              </motion.a>
            </div>
          </nav>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
