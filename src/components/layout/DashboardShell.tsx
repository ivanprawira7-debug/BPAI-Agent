"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowCounterClockwise,
  Bell,
  CaretDown,
  SignOut,
  ChatCircleDots,
  CheckCircle,
  Database,
  FileXls,
  GearSix,
  Info,
  Key,
  List,
  PaperPlaneTilt,
  SlidersHorizontal,
  SquaresFour,
  Table,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { useWorkspace } from "@/context/WorkspaceContext";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

interface NavItem {
  label: string;
  href: string;
  matchPrefix: string;
  icon: React.ComponentType<{
    size?: number;
    weight?: "regular" | "fill" | "bold";
    className?: string;
    "aria-hidden"?: boolean;
  }>;
}

const WORKSPACE_NAV: NavItem[] = [
  {
    label: "Dashboard",
    href: "/dashboard",
    matchPrefix: "/dashboard",
    icon: SquaresFour,
  },
  {
    label: "Struktur Data",
    href: "/schema/default",
    matchPrefix: "/schema",
    icon: Table,
  },
  {
    label: "AI Agent",
    href: "/agents/default",
    matchPrefix: "/agents",
    icon: SlidersHorizontal,
  },
  {
    label: "Simulasi Chat",
    href: "/simulator",
    matchPrefix: "/simulator",
    icon: ChatCircleDots,
  },
];

const INTEGRASI_NAV: NavItem[] = [
  {
    label: "Google Sheets",
    href: "/integrations/sheets",
    matchPrefix: "/integrations/sheets",
    icon: FileXls,
  },
  {
    label: "Telegram Bot",
    href: "/integrations/telegram",
    matchPrefix: "/integrations/telegram",
    icon: PaperPlaneTilt,
  },
  {
    label: "API Keys",
    href: "/settings/api-keys",
    matchPrefix: "/settings/api-keys",
    icon: Key,
  },
];

const ROUTE_TITLES: Array<{ match: string; title: string }> = [
  { match: "/dashboard", title: "Dashboard" },
  { match: "/schema", title: "Struktur Data" },
  { match: "/agents", title: "AI Agent" },
  { match: "/simulator", title: "Simulasi Chat" },
  { match: "/integrations/sheets", title: "Google Sheets" },
  { match: "/integrations/telegram", title: "Telegram Bot" },
  { match: "/settings/api-keys", title: "API Keys" },
  { match: "/settings", title: "Pengaturan" },
];

function resolvePageTitle(pathname: string, overrideTitle?: string): string {
  if (overrideTitle) return overrideTitle;
  const found = ROUTE_TITLES.find(
    (entry) => pathname === entry.match || pathname.startsWith(`${entry.match}/`)
  );
  return found ? found.title : "Dashboard";
}

function isRouteActive(pathname: string, item: NavItem): boolean {
  if (item.href === "/settings") {
    return pathname === "/settings";
  }
  return pathname === item.href || pathname.startsWith(`${item.matchPrefix}/`);
}

interface SidebarBodyProps {
  pathname: string;
  onNavigate?: () => void;
}

function SidebarBody({ pathname, onNavigate }: SidebarBodyProps) {
  const {
    completedStepsCount,
    isReadyToPublish,
    isBotPublished,
    publishBot,
  } = useWorkspace();

  const progressPercent = Math.round((completedStepsCount / 4) * 100);
  const isSettingsActive = pathname === "/settings";

  return (
    <div className="flex h-full flex-col justify-between p-3.5">
      <div className="flex flex-col gap-5 overflow-y-auto">
        <Link
          href="/dashboard"
          onClick={onNavigate}
          className="flex items-center gap-2.5 rounded-[10px] px-2 py-1.5 text-[#1D1D1F] hover:bg-[#E5E5EA]/60 transition-colors"
        >
          <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-[#1D1D1F] text-xs font-bold tracking-tight text-[#FFFFFF]"
          >
            BP
          </span>
          <div className="flex flex-col leading-tight">
            <span className="text-sm font-bold tracking-tight text-[#1D1D1F]">
              BPAI Agent
            </span>
            <span className="text-xs text-[#6E6E73]">
              Otomasi Booking Telegram
            </span>
          </div>
        </Link>

        <nav aria-label="Navigasi utama" className="flex flex-col gap-5">
          <div>
            <p className="px-2.5 text-[11px] font-semibold tracking-wider text-[#6E6E73] uppercase">
              WORKSPACE
            </p>
            <ul className="mt-1.5 flex flex-col gap-1">
              {WORKSPACE_NAV.map((item) => {
                const active = isRouteActive(pathname, item);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex min-h-[44px] items-center gap-3 rounded-[10px] px-2.5 text-sm transition-colors",
                        active
                          ? "bg-[#E8F2FF] font-semibold text-[#0066D6]"
                          : "font-medium text-[#1D1D1F] hover:bg-[#E5E5EA]/70"
                      )}
                    >
                      <Icon
                        size={20}
                        weight={active ? "fill" : "regular"}
                        aria-hidden={true}
                        className={cn(
                          "shrink-0",
                          active ? "text-[#007AFF]" : "text-[#6E6E73]"
                        )}
                      />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>

          <div>
            <p className="px-2.5 text-[11px] font-semibold tracking-wider text-[#6E6E73] uppercase">
              INTEGRASI
            </p>
            <ul className="mt-1.5 flex flex-col gap-1">
              {INTEGRASI_NAV.map((item) => {
                const active = isRouteActive(pathname, item);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex min-h-[44px] items-center gap-3 rounded-[10px] px-2.5 text-sm transition-colors",
                        active
                          ? "bg-[#E8F2FF] font-semibold text-[#0066D6]"
                          : "font-medium text-[#1D1D1F] hover:bg-[#E5E5EA]/70"
                      )}
                    >
                      <Icon
                        size={20}
                        weight={active ? "fill" : "regular"}
                        aria-hidden={true}
                        className={cn(
                          "shrink-0",
                          active ? "text-[#007AFF]" : "text-[#6E6E73]"
                        )}
                      />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </nav>
      </div>

      <div className="mt-4 flex flex-col gap-3 border-t border-[#E5E5EA] pt-3">
        <Link
          href="/settings"
          onClick={onNavigate}
          aria-current={isSettingsActive ? "page" : undefined}
          className={cn(
            "flex min-h-[44px] items-center gap-3 rounded-[10px] px-2.5 text-sm transition-colors",
            isSettingsActive
              ? "bg-[#E8F2FF] font-semibold text-[#0066D6]"
              : "font-medium text-[#1D1D1F] hover:bg-[#E5E5EA]/70"
          )}
        >
          <GearSix
            size={20}
            weight={isSettingsActive ? "fill" : "regular"}
            aria-hidden={true}
            className={cn(
              "shrink-0",
              isSettingsActive ? "text-[#007AFF]" : "text-[#6E6E73]"
            )}
          />
          <span>Pengaturan</span>
        </Link>

        <section
          aria-label="Status Bot"
          className="rounded-[14px] border border-[#E5E5EA] bg-[#FFFFFF] p-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#1D1D1F]">
              Status Bot
            </span>
            <span className="text-xs font-medium text-[#6E6E73]">
              {completedStepsCount}/4 siap
            </span>
          </div>

          <div
            role="progressbar"
            aria-label="Progres kesiapan bot"
            aria-valuenow={completedStepsCount}
            aria-valuemin={0}
            aria-valuemax={4}
            className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E5EA]"
          >
            <div
              className={cn(
                "h-full rounded-full transition-all duration-200",
                isBotPublished ? "bg-[#1B7A32]" : "bg-[#007AFF]"
              )}
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          <p className="mt-2 text-xs leading-relaxed text-[#6E6E73]">
            {isBotPublished
              ? "Bot aktif menerima booking pelanggan melalui Telegram."
              : isReadyToPublish
              ? "Semua 4 langkah selesai. Bot siap dipublikasikan."
              : "Lengkapi 4 langkah konfigurasi untuk mengaktifkan bot."}
          </p>

          <div className="mt-3">
            {isBotPublished ? (
              <Badge
                variant="success"
                className="w-full justify-center py-2.5 text-xs"
              >
                Bot Aktif
              </Badge>
            ) : (
              <Button
                variant="primary"
                size="sm"
                fullWidth
                disabled={!isReadyToPublish}
                onClick={publishBot}
              >
                Publikasikan Bot
              </Button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

export interface DashboardShellProps {
  title?: string;
  children: React.ReactNode;
}

function DashboardShellInner({ title, children }: DashboardShellProps) {
  const pathname = usePathname();
  const prefersReducedMotion = useReducedMotion();
  const {
    businessProfile,
    notifications,
    unreadNotificationsCount,
    markAllNotificationsRead,
    loadConnectedDemo,
    sheetsSource,
    resetDemo,
  } = useWorkspace();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const notifContainerRef = useRef<HTMLDivElement>(null);
  const workspaceContainerRef = useRef<HTMLDivElement>(null);

  const pageTitle = resolvePageTitle(pathname, title);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
        setNotifOpen(false);
        setWorkspaceMenuOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    if (!notifOpen && !workspaceMenuOpen) return;
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      if (
        notifOpen &&
        notifContainerRef.current &&
        !notifContainerRef.current.contains(target)
      ) {
        setNotifOpen(false);
      }
      if (
        workspaceMenuOpen &&
        workspaceContainerRef.current &&
        !workspaceContainerRef.current.contains(target)
      ) {
        setWorkspaceMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [notifOpen, workspaceMenuOpen]);

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#1D1D1F] flex">
      {/* Floating Rounded Sidebar Desktop (>= 640px) */}
      <aside
        aria-label="Sidebar navigasi"
        className="hidden sm:flex sm:w-[248px] sm:shrink-0 sm:flex-col sm:m-3 sm:rounded-[16px] sm:bg-[#F5F5F7] sm:border sm:border-[#E5E5EA] sm:sticky sm:top-3 sm:h-[calc(100vh-24px)]"
      >
        <SidebarBody pathname={pathname} />
      </aside>

      {/* Slide-over Drawer Mobile (< 640px) */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-50 sm:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Menu navigasi"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.16 }}
              className="fixed inset-0 bg-[#1D1D1F]/40"
              onClick={() => setMobileMenuOpen(false)}
            />
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{
                duration: prefersReducedMotion ? 0 : 0.2,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="fixed inset-y-3 left-3 z-50 flex w-[264px] max-w-[calc(100vw-24px)] flex-col rounded-[16px] border border-[#E5E5EA] bg-[#F5F5F7]"
            >
              <div className="flex items-center justify-between border-b border-[#E5E5EA] px-3.5 py-2.5">
                <span className="text-xs font-semibold tracking-wider text-[#6E6E73] uppercase">
                  Menu Navigasi
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Tutup menu navigasi"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-[#1D1D1F] hover:bg-[#E5E5EA]/70"
                >
                  <X size={20} weight="bold" aria-hidden="true" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">
                <SidebarBody
                  pathname={pathname}
                  onNavigate={() => setMobileMenuOpen(false)}
                />
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Konten Utama + Topbar */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-[64px] shrink-0 items-center justify-between gap-3 border-b border-[#E5E5EA] bg-[#FFFFFF]/95 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-expanded={mobileMenuOpen}
              aria-label="Buka menu navigasi"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[10px] border border-[#8E8E93] bg-[#FFFFFF] px-3 text-sm font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] sm:hidden"
            >
              <List size={18} weight="bold" aria-hidden="true" />
              <span>Menu</span>
            </button>

            <h1 className="truncate text-lg font-semibold tracking-tight text-[#1D1D1F]">
              {pageTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Tombol Notifikasi + Popover */}
            <div ref={notifContainerRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setWorkspaceMenuOpen(false);
                  setNotifOpen((prev) => !prev);
                }}
                aria-label="Notifikasi"
                aria-expanded={notifOpen}
                aria-haspopup="true"
                className="relative inline-flex h-11 w-11 items-center justify-center rounded-[10px] border border-[#E5E5EA] bg-[#FFFFFF] text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors"
              >
                <Bell size={20} weight="regular" aria-hidden="true" />
                {unreadNotificationsCount > 0 && (
                  <span
                    aria-label={`${unreadNotificationsCount} notifikasi belum dibaca`}
                    className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-[#007AFF]"
                  />
                )}
              </button>

              {notifOpen && (
                <div
                  role="region"
                  aria-label="Daftar notifikasi"
                  className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-32px)] rounded-[14px] border border-[#E5E5EA] bg-[#FFFFFF] p-4 shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-[#E5E5EA] pb-2.5">
                    <span className="text-sm font-semibold text-[#1D1D1F]">
                      Notifikasi
                    </span>
                    {unreadNotificationsCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllNotificationsRead}
                        className="text-xs font-semibold text-[#0066D6] hover:underline"
                      >
                        Tandai semua dibaca
                      </button>
                    )}
                  </div>

                  {notifications.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[#6E6E73]">
                      Belum ada aktivitas operasional.
                    </p>
                  ) : (
                    <ul className="mt-2.5 flex max-h-72 flex-col gap-2 overflow-y-auto">
                      {notifications.map((item) => (
                        <li
                          key={item.id}
                          className={cn(
                            "rounded-[10px] border p-2.5 text-left",
                            item.read
                              ? "border-[#E5E5EA] bg-[#FFFFFF]"
                              : "border-[#E5E5EA] bg-[#F5F5F7]"
                          )}
                        >
                          <div className="flex items-start gap-2">
                            {item.type === "success" ? (
                              <CheckCircle
                                size={16}
                                weight="fill"
                                aria-hidden="true"
                                className="mt-0.5 shrink-0 text-[#1B7A32]"
                              />
                            ) : item.type === "warning" ? (
                              <WarningCircle
                                size={16}
                                weight="fill"
                                aria-hidden="true"
                                className="mt-0.5 shrink-0 text-[#B25000]"
                              />
                            ) : (
                              <Info
                                size={16}
                                weight="fill"
                                aria-hidden="true"
                                className="mt-0.5 shrink-0 text-[#007AFF]"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-[#1D1D1F]">
                                {item.title}
                              </p>
                              <p className="mt-0.5 text-xs leading-relaxed text-[#6E6E73]">
                                {item.detail}
                              </p>
                              <p className="mt-1 text-[11px] text-[#6E6E73]">
                                {item.timeLabel}
                              </p>
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {/* Dropdown Workspace RN Rental PS Nusantara */}
            <div ref={workspaceContainerRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen(false);
                  setWorkspaceMenuOpen((prev) => !prev);
                }}
                aria-expanded={workspaceMenuOpen}
                aria-haspopup="menu"
                aria-label={`Menu workspace ${businessProfile.name}`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[10px] border border-[#E5E5EA] bg-[#F5F5F7] px-2.5 py-1.5 text-sm font-medium text-[#1D1D1F] hover:bg-[#E5E5EA]/70 transition-colors"
              >
                <span
                  aria-hidden="true"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] bg-[#1D1D1F] text-xs font-bold text-[#FFFFFF]"
                >
                  {businessProfile.initials}
                </span>
                <span className="hidden max-w-[168px] truncate sm:inline">
                  {businessProfile.name}
                </span>
                <CaretDown
                  size={14}
                  weight="bold"
                  aria-hidden="true"
                  className={cn(
                    "text-[#6E6E73] transition-transform duration-150",
                    workspaceMenuOpen && "rotate-180"
                  )}
                />
              </button>

              {workspaceMenuOpen && (
                <div
                  role="menu"
                  aria-label="Opsi workspace dan demo"
                  className="absolute right-0 mt-2 w-64 max-w-[calc(100vw-32px)] rounded-[14px] border border-[#E5E5EA] bg-[#FFFFFF] p-2 shadow-sm"
                >
                  <div className="border-b border-[#E5E5EA] px-2.5 py-2">
                    <p className="text-sm font-semibold text-[#1D1D1F] truncate">
                      {businessProfile.name}
                    </p>
                    <p className="font-mono text-xs text-[#6E6E73] truncate">
                      {businessProfile.ownerEmail}
                    </p>
                  </div>

                  <div className="mt-1.5 flex flex-col gap-1">
                    <Link
                      href="/settings"
                      role="menuitem"
                      onClick={() => setWorkspaceMenuOpen(false)}
                      className="flex min-h-[44px] items-center gap-2.5 rounded-[10px] px-2.5 text-sm font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors"
                    >
                      <GearSix size={18} weight="regular" aria-hidden="true" className="text-[#6E6E73]" />
                      <span>Pengaturan Workspace</span>
                    </Link>
                    <form action="/api/auth/logout" method="post">
                      <button type="submit" role="menuitem"
                        className="flex min-h-[44px] w-full items-center gap-2.5 rounded-[10px] px-2.5 text-sm font-medium text-[#B42318] hover:bg-[#FFF1F0]">
                        <SignOut size={18} aria-hidden="true" /> Keluar
                      </button>
                    </form>
                  </div>

                  <div className="my-1.5 border-t border-[#E5E5EA]" />

                  <div className="flex flex-col gap-1">
                    <p className="px-2.5 pt-1 text-[11px] font-semibold tracking-wider text-[#6E6E73] uppercase">
                      Kontrol Demo
                    </p>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={sheetsSource.connected}
                      title={sheetsSource.connected ? "Putuskan koneksi Google sebelum menggunakan data demo." : undefined}
                      onClick={() => {
                        loadConnectedDemo();
                        setWorkspaceMenuOpen(false);
                      }}
                      className="flex min-h-[44px] w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left text-sm font-medium text-[#0066D6] hover:bg-[#E8F2FF] transition-colors"
                    >
                      <Database size={18} weight="regular" aria-hidden="true" className="shrink-0 text-[#007AFF]" />
                      <span>{sheetsSource.connected ? "Google aktif · demo nonaktif" : "Isi Data Demo Terhubung"}</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        resetDemo();
                        setWorkspaceMenuOpen(false);
                      }}
                      className="flex min-h-[44px] w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left text-sm font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors"
                    >
                      <ArrowCounterClockwise size={18} weight="regular" aria-hidden="true" className="shrink-0 text-[#6E6E73]" />
                      <span>Reset ke Kondisi Awal (0/4)</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
export function DashboardShell(props: DashboardShellProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FFFFFF] text-[#1D1D1F]" />
      }
    >
      <DashboardShellInner {...props} />
    </Suspense>
  );
}
