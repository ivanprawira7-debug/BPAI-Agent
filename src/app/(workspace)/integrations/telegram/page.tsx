"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowSquareOut,
  Check,
  CheckCircle,
  Copy,
  Eye,
  EyeSlash,
  LinkSimple,
  PaperPlaneTilt,
  WarningCircle,
  XCircle,
} from "@phosphor-icons/react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { useWorkspace } from "@/context/WorkspaceContext";
import { cn } from "@/lib/cn";

export default function TelegramIntegrationPage() {
  const {
    isSheetsConnected,
    isSchemaApproved,
    isAgentConfigured,
    isTelegramConnected,
    isBotPublished,
    completedStepsCount,
    isReadyToPublish,
    businessProfile,
    setTelegramConnected,
    publishBot,
    unpublishBot,
  } = useWorkspace();

  const [botToken, setBotToken] = useState("7491820415:AAH8xK2pL9mN4qR7vT1wY6zB3cD5eF0gH2i");
  const [showToken, setShowToken] = useState(false);
  const [tokenError, setTokenError] = useState<string | undefined>(undefined);
  const [verifying, setVerifying] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const botUsername = businessProfile.telegramBotUsername || "@RentalPSNusantaraBot";
  const cleanHandle = botUsername.replace(/^@/, "");
  const telegramUrl = `https://t.me/${cleanHandle}`;
  const webhookEndpoint = "/webhooks/telegram/bot_rn_01";

  function handleVerifyToken(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!botToken.trim() || !botToken.includes(":")) {
      setTokenError("Format token BotFather tidak valid. Pastikan mengandung tanda titik dua (:).");
      return;
    }

    setTokenError(undefined);
    setVerifying(true);
    window.setTimeout(() => {
      setVerifying(false);
      setTelegramConnected(true);
    }, 600);
  }

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(telegramUrl);
    } catch {
      // Tetap tampilkan status tersalin pada lingkungan tanpa izin clipboard
    }
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2500);
  }

  const readinessItems = [
    {
      label: "Google Sheets terhubung",
      done: isSheetsConnected,
      href: "/integrations/sheets",
    },
    {
      label: "Struktur data disetujui",
      done: isSchemaApproved,
      href: "/schema/default",
    },
    {
      label: "Aturan AI Agent tersimpan",
      done: isAgentConfigured,
      href: "/agents/default",
    },
    {
      label: "Token Telegram terverifikasi",
      done: isTelegramConnected,
      href: "/integrations/telegram",
    },
  ];

  return (
    <DashboardShell title="Telegram Bot">
      <div className="mx-auto flex max-w-6xl flex-col gap-5">
        {/* Header Langkah */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-mono text-xs font-semibold tracking-wider text-[#0066D6] uppercase">
              Langkah 4 dari 4
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-[#1D1D1F]">
              Hubungkan &amp; Publikasikan Telegram Bot
            </h2>
            <p className="mt-1 text-sm text-[#6E6E73]">
              Verifikasi token BotFather lalu publikasikan bot agar pelanggan dapat mulai booking melalui Telegram.
            </p>
          </div>
          {isBotPublished ? (
            <Badge variant="success">Bot Aktif</Badge>
          ) : isTelegramConnected ? (
            <Badge variant="info">Token Terverifikasi</Badge>
          ) : (
            <Badge variant="neutral">Belum Terhubung</Badge>
          )}
        </div>

        {/* Layout Split 2 Kolom (Kiri 62% / Kanan 38%) */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,62fr)_minmax(0,38fr)] lg:items-start">
          {/* Kolom Kiri */}
          <div className="flex flex-col gap-5">
            {/* Kiri Atas: Koneksi Bot Telegram */}
            <Card>
              <CardHeader className="flex-row items-start justify-between gap-3">
                <div>
                  <CardTitle>Koneksi Bot Telegram</CardTitle>
                  <CardDescription>
                    Tempelkan API Token dari @BotFather untuk mengaktifkan webhook otomatis.
                  </CardDescription>
                </div>
                {isTelegramConnected && (
                  <Badge variant="success">Token Terverifikasi</Badge>
                )}
              </CardHeader>

              <CardContent>
                <form onSubmit={handleVerifyToken} noValidate className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="telegram-bot-token"
                      className="inline-flex items-center gap-1 text-sm font-medium text-[#1D1D1F]"
                    >
                      <span>Token API @BotFather</span>
                      <span className="text-[#C81E1E]" aria-hidden="true">
                        *
                      </span>
                    </label>
                    <div className="relative">
                      <input
                        id="telegram-bot-token"
                        type={showToken ? "text" : "password"}
                        value={botToken}
                        onChange={(e) => setBotToken(e.target.value)}
                        placeholder="123456789:AAH..."
                        required
                        aria-invalid={Boolean(tokenError) || undefined}
                        aria-describedby={tokenError ? "telegram-token-error" : undefined}
                        className={cn(
                          "min-h-[44px] w-full rounded-[10px] border bg-[#FFFFFF] pl-3.5 pr-12 py-2.5 font-mono text-sm text-[#1D1D1F] placeholder:text-[#6E6E73]",
                          tokenError
                            ? "border-[#C81E1E]"
                            : "border-[#8E8E93] hover:border-[#1D1D1F]"
                        )}
                      />
                      <button
                        type="button"
                        onClick={() => setShowToken((prev) => !prev)}
                        aria-label={showToken ? "Sembunyikan token bot" : "Lihat token bot"}
                        className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-[8px] text-[#6E6E73] hover:bg-[#F5F5F7] hover:text-[#1D1D1F]"
                      >
                        {showToken ? (
                          <EyeSlash size={18} weight="regular" aria-hidden="true" />
                        ) : (
                          <Eye size={18} weight="regular" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                    {tokenError && (
                      <p
                        id="telegram-token-error"
                        role="alert"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C81E1E]"
                      >
                        <XCircle size={15} weight="fill" aria-hidden="true" className="shrink-0" />
                        <span>{tokenError}</span>
                      </p>
                    )}
                  </div>

                  {/* Detail Bot & Webhook setelah terverifikasi */}
                  {isTelegramConnected && (
                    <div className="grid grid-cols-1 gap-3 rounded-[12px] border border-[#E5E5EA] bg-[#F5F5F7] p-4 sm:grid-cols-2">
                      <div>
                        <p className="text-xs font-medium text-[#6E6E73]">
                          Username Bot
                        </p>
                        <p className="mt-1 font-mono text-sm font-semibold text-[#1D1D1F]">
                          {botUsername}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-[#6E6E73]">
                          Endpoint Webhook
                        </p>
                        <p className="mt-1 break-all font-mono text-xs font-semibold text-[#0066D6]">
                          {webhookEndpoint}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Baris Aksi Verifikasi & Publikasi (tersinkron dengan Sidebar) */}
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <Button
                      type="submit"
                      variant="secondary"
                      loading={verifying}
                    >
                      Verifikasi Token
                    </Button>

                    {isBotPublished ? (
                      <>
                        <Badge
                          variant="success"
                          className="min-h-[44px] px-4 text-sm"
                        >
                          Bot Aktif
                        </Badge>
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={unpublishBot}
                        >
                          Nonaktifkan Bot
                        </Button>
                      </>
                    ) : (
                      <Button
                        type="button"
                        variant="primary"
                        disabled={!isReadyToPublish}
                        onClick={publishBot}
                        leftIcon={<PaperPlaneTilt size={17} weight="fill" />}
                      >
                        Publikasikan Bot
                      </Button>
                    )}
                  </div>

                  {!isReadyToPublish && !isBotPublished && (
                    <p className="text-xs text-[#6E6E73]">
                      Tombol Publikasikan Bot akan aktif otomatis setelah keempat syarat di panel kanan selesai ({completedStepsCount}/4 siap).
                    </p>
                  )}
                </form>
              </CardContent>
            </Card>

            {/* Kiri Bawah: Tautan Akses Pelanggan */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <LinkSimple size={18} weight="bold" aria-hidden="true" className="text-[#007AFF]" />
                  <CardTitle>Tautan Akses Pelanggan</CardTitle>
                </div>
                <CardDescription>
                  Bagikan tautan ini di bio media sosial atau meja kasir agar pelanggan dapat langsung booking lewat Telegram.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 flex-1 rounded-[10px] border border-[#E5E5EA] bg-[#F5F5F7] px-3.5 py-2.5">
                  <p className="truncate font-mono text-sm font-medium text-[#1D1D1F]">
                    {telegramUrl}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={handleCopyLink}
                    leftIcon={
                      copiedLink ? (
                        <Check size={16} weight="bold" className="text-[#1B7A32]" />
                      ) : (
                        <Copy size={16} weight="regular" />
                      )
                    }
                  >
                    {copiedLink ? "Tersalin" : "Salin Tautan"}
                  </Button>
                  <a
                    href={telegramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[10px] bg-[#0066D6] px-4 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#0052AD] transition-colors"
                  >
                    <span>Buka di Telegram</span>
                    <ArrowSquareOut size={16} weight="bold" aria-hidden="true" />
                  </a>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Kolom Kanan */}
          <div className="flex flex-col gap-5">
            {/* Kanan Atas: Kesiapan Publikasi */}
            <Card>
              <CardHeader className="flex-row items-center justify-between gap-2">
                <CardTitle>Kesiapan Publikasi</CardTitle>
                <span className="text-xs font-semibold text-[#6E6E73]">
                  {completedStepsCount} dari 4 siap
                </span>
              </CardHeader>
              <CardContent>
                <ul className="flex flex-col gap-2">
                  {readinessItems.map((item) => (
                    <li key={item.label}>
                      <Link
                        href={item.href}
                        className="flex min-h-[44px] items-center justify-between gap-3 rounded-[10px] border border-[#E5E5EA] bg-[#FFFFFF] px-3 py-2 text-sm hover:bg-[#F5F5F7] transition-colors"
                      >
                        <span className="font-medium text-[#1D1D1F]">
                          {item.label}
                        </span>
                        {item.done ? (
                          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#1B7A32]">
                            <CheckCircle size={15} weight="fill" aria-hidden="true" />
                            <span>Siap</span>
                          </span>
                        ) : (
                          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#B25000]">
                            <WarningCircle size={15} weight="fill" aria-hidden="true" />
                            <span>Belum</span>
                          </span>
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            {/* Kanan Bawah: Cara Ambil Token @BotFather */}
            <Card>
              <CardHeader>
                <CardTitle>Cara Ambil Token @BotFather</CardTitle>
                <CardDescription>
                  Tiga langkah singkat membuat bot Telegram resmi untuk usaha Anda.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ol className="flex flex-col gap-3 text-sm text-[#1D1D1F]">
                  <li className="flex items-start gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E8F2FF] font-mono text-xs font-semibold text-[#0066D6]">
                      1
                    </span>
                    <span className="leading-relaxed text-[#6E6E73]">
                      Buka aplikasi Telegram dan cari akun resmi{" "}
                      <span className="font-mono font-semibold text-[#1D1D1F]">
                        @BotFather
                      </span>
                      .
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E8F2FF] font-mono text-xs font-semibold text-[#0066D6]">
                      2
                    </span>
                    <span className="leading-relaxed text-[#6E6E73]">
                      Kirim perintah{" "}
                      <span className="font-mono font-semibold text-[#1D1D1F]">
                        /newbot
                      </span>
                      , lalu tentukan nama tampilan dan username bot yang berakhiran{" "}
                      <span className="font-mono text-[#1D1D1F]">Bot</span>.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E8F2FF] font-mono text-xs font-semibold text-[#0066D6]">
                      3
                    </span>
                    <span className="leading-relaxed text-[#6E6E73]">
                      Salin HTTP API Token yang diberikan BotFather, tempelkan pada kolom di samping, lalu klik{" "}
                      <span className="font-semibold text-[#1D1D1F]">
                        Verifikasi Token
                      </span>
                      .
                    </span>
                  </li>
                </ol>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}