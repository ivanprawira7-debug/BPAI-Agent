"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowSquareOut,
  Check,
  CheckCircle,
  CircleNotch,
  Copy,
  Eye,
  EyeSlash,
  Key,
  PaperPlaneTilt,
  ShieldCheck,
  WarningCircle,
  X,
  XCircle,
} from "@phosphor-icons/react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { TelegramSidebarInfo } from "@/components/telegram/TelegramSidebarInfo";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";

type Bot = {
  id: string;
  username: string;
  displayName: string;
  connected: true;
  webhookUrl?: string | null;
};

type OwnerLink = {
  linked: boolean;
  telegramUserId: string | null;
  verifiedAt: string | null;
  activeCodeExpiresAt: string | null;
};

type PairingPayload = {
  code: string;
  expiresAt: string;
  maxAttempts: number;
  deepLink: string;
};

const messages: Record<string, string> = {
  token_format: "Format token tidak sesuai. Salin seluruh token dari BotFather.",
  token_invalid: "Token ditolak Telegram. Periksa kembali token di BotFather.",
  bot_in_use: "Bot ini sudah terhubung ke usaha lain.",
  telegram_unavailable: "Telegram belum dapat dihubungi. Coba lagi sebentar.",
  save_failed: "Koneksi belum berhasil disimpan. Coba lagi.",
  session: "Sesi berakhir. Masuk kembali dan ulangi.",
  https_required:
    "APP_URL masih menggunakan HTTP. Siapkan URL HTTPS publik, ubah APP_URL, lalu mulai ulang aplikasi.",
  bot_missing: "Hubungkan bot terlebih dahulu.",
  agent_required: "Simpan konfigurasi AI Agent sebelum mengaktifkan bot.",
  webhook_failed: "Webhook gagal dipasang. Periksa URL HTTPS dan coba lagi.",
  webhook_remove_failed:
    "Webhook lama belum berhasil dilepas dari Telegram. Coba lagi.",
  database_migration:
    "Tabel akses owner belum tersedia. Jalankan npm run db:deploy, lalu coba lagi.",
  owner_unavailable:
    "Server belum dapat membuat kode owner. Periksa koneksi MySQL, kunci enkripsi, dan log Next.js.",
};

async function ownerResponse<T extends { error?: string }>(
  response: Response,
  fallback: string
): Promise<T> {
  const data = (await response.json().catch(() => null)) as T | null;
  if (!data || typeof data !== "object") {
    throw new Error(
      "Server tidak mengirim respons yang valid. Periksa log Next.js dan koneksi MySQL."
    );
  }
  if (!response.ok) throw new Error(messages[data.error || ""] || fallback);
  return data;
}

export default function TelegramIntegrationPage() {
  const reduced = useReducedMotion();
  const router = useRouter();
  const [bot, setBot] = useState<Bot | null>(null);
  const [token, setToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [ownerLink, setOwnerLink] = useState<OwnerLink | null>(null);
  const [pairing, setPairing] = useState<PairingPayload | null>(null);
  const [ownerBusy, setOwnerBusy] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [disconnectModalOpen, setDisconnectModalOpen] = useState(false);

  const telegramUrl = bot ? `https://t.me/${bot.username}` : "";

  useEffect(() => {
    Promise.all([
      fetch("/api/telegram/connection", { cache: "no-store" }).then(
        async (response) => {
          if (!response.ok)
            throw new Error("Gagal memuat status koneksi Telegram.");
          return response.json() as Promise<{ bot: Bot | null }>;
        }
      ),
      fetch("/api/telegram/owner", { cache: "no-store" }).then(
        async (response) => {
          return ownerResponse<{ owner: OwnerLink | null; error?: string }>(
            response,
            "Gagal memuat status akses owner."
          );
        }
      ),
    ])
      .then(([connData, ownerData]) => {
        setBot(connData.bot);
        setOwnerLink(ownerData.owner);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!disconnectModalOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setDisconnectModalOpen(false);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [disconnectModalOpen]);

  async function connect(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/telegram/connection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = (await response.json()) as { bot?: Bot; error?: string };
      if (!response.ok || !data.bot)
        throw new Error(messages[data.error || ""] || "Koneksi gagal. Coba lagi.");
      setBot(data.bot);
      toast.success(`Bot @${data.bot.username} berhasil terhubung.`);
      setToken("");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Koneksi gagal.");
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    setError("");
    setDisconnectModalOpen(false);
    try {
      const response = await fetch("/api/telegram/connection", {
        method: "DELETE",
      });
      if (!response.ok) throw new Error("Gagal memutus koneksi.");
      setBot(null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memutus koneksi.");
    } finally {
      setBusy(false);
    }
  }

  async function changeWebhook(enable: boolean) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/telegram/webhook/setup", {
        method: enable ? "POST" : "DELETE",
      });
      const data = (await response.json()) as {
        webhookUrl?: string | null;
        error?: string;
      };
      if (!response.ok)
        throw new Error(messages[data.error || ""] || "Gagal mengubah webhook.");
      setBot((previous) =>
        previous ? { ...previous, webhookUrl: data.webhookUrl } : previous
      );
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mengubah webhook.");
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    if (!telegramUrl) return;
    try {
      await navigator.clipboard.writeText(telegramUrl);
      setCopied(true);
      toast.success("Tautan bot Telegram disalin.");
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setError("Tautan belum dapat disalin. Salin alamat yang tampil secara manual.");
    }
  }

  async function generateOwnerCode() {
    setOwnerBusy(true);
    setError("");
    try {
      const response = await fetch("/api/telegram/owner", { method: "POST" });
      const data = await ownerResponse<{
        pairing?: PairingPayload;
        owner?: OwnerLink;
        error?: string;
      }>(response, "Gagal membuat kode akses owner.");
      if (!data.pairing)
        throw new Error(
          "Server belum mengirim kode akses owner. Periksa log Next.js."
        );
      setPairing(data.pairing);
      if (data.owner) setOwnerLink(data.owner);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal membuat kode akses owner.");
    } finally {
      setOwnerBusy(false);
    }
  }

  async function revokeOwner() {
    setOwnerBusy(true);
    setError("");
    try {
      const response = await fetch("/api/telegram/owner", { method: "DELETE" });
      const data = await ownerResponse<{ owner?: OwnerLink; error?: string }>(
        response,
        "Gagal mencabut akses owner."
      );
      setPairing(null);
      if (data.owner) setOwnerLink(data.owner);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mencabut akses owner.");
    } finally {
      setOwnerBusy(false);
    }
  }

  async function copyPairingCode() {
    if (!pairing?.code) return;
    try {
      await navigator.clipboard.writeText(`/admin ${pairing.code}`);
      setCopiedCode(true);
      toast.success("Perintah /admin disalin.");
      window.setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      setError("Kode pairing belum dapat disalin. Salin secara manual.");
    }
  }

  return (
    <DashboardShell title="Telegram Bot">
      <div className="mx-auto flex max-w-6xl flex-col gap-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#0066D6]">
              Langkah 4 dari 4
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2.5">
              <h2 className="text-xl font-bold tracking-tight text-[#1D1D1F]">
                {bot ? "Bot Telegram Anda" : "Hubungkan Bot Telegram"}
              </h2>
              {bot?.webhookUrl ? (
                <Badge variant="success">Bot Aktif</Badge>
              ) : bot ? (
                <Badge variant="info">Token Terverifikasi</Badge>
              ) : (
                <Badge variant="neutral">Belum Terhubung</Badge>
              )}
            </div>
            <p className="mt-1 text-sm text-[#6E6E73]">
              {bot
                ? "Kelola koneksi webhook, QR code pelanggan, dan tautan akses owner Telegram."
                : "Hubungkan token dari @BotFather untuk mengaktifkan layanan booking pelanggan di Telegram."}
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-[12px] border border-[#F5C6C6] bg-[#FCECEC] px-4 py-3 text-sm font-medium text-[#C81E1E]"
          >
            <XCircle
              size={18}
              weight="fill"
              aria-hidden="true"
              className="mt-0.5 shrink-0"
            />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,62fr)_minmax(0,38fr)] lg:items-start">
          <div className="flex flex-col gap-5">
            <Card>
              <CardHeader className="flex-row items-start justify-between gap-3">
                <div>
                  <CardTitle>Koneksi Bot Telegram</CardTitle>
                  <CardDescription>
                    Token diverifikasi langsung dengan Telegram dan disimpan terenkripsi di server.
                  </CardDescription>
                </div>
                {bot && <Badge variant="success">Terhubung</Badge>}
              </CardHeader>

              <CardContent>
                {loading ? (
                  <div
                    role="status"
                    className="flex items-center gap-2.5 py-4 text-sm text-[#6E6E73]"
                  >
                    <CircleNotch
                      size={18}
                      weight="bold"
                      aria-hidden="true"
                      className="animate-spin text-[#007AFF]"
                    />
                    <span>Memeriksa status koneksi Telegram...</span>
                  </div>
                ) : bot ? (
                  <div className="flex flex-wrap items-center justify-between gap-4 rounded-[12px] border border-[#CBEAD2] bg-[#EBF7EE] p-4">
                    <div className="flex items-start gap-3 min-w-0">
                      <CheckCircle
                        size={20}
                        weight="fill"
                        aria-hidden="true"
                        className="mt-0.5 shrink-0 text-[#1B7A32]"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#1B7A32]">
                          Bot terhubung
                        </p>
                        <p className="mt-0.5 truncate text-sm font-semibold text-[#1D1D1F]">
                          {bot.displayName}
                        </p>
                        <p className="truncate font-mono text-xs text-[#6E6E73]">
                          @{bot.username}
                        </p>
                      </div>
                    </div>

                    <Button
                      type="button"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => setDisconnectModalOpen(true)}
                    >
                      Putuskan Koneksi
                    </Button>
                  </div>
                ) : (
                  <form onSubmit={connect} className="flex flex-col gap-4">
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="telegram-token"
                        className="inline-flex items-center gap-1 text-sm font-medium text-[#1D1D1F]"
                      >
                        <span>Token dari @BotFather</span>
                        <span className="text-[#C81E1E]" aria-hidden="true">
                          *
                        </span>
                      </label>
                      <div className="relative">
                        <input
                          id="telegram-token"
                          type={showToken ? "text" : "password"}
                          autoComplete="off"
                          value={token}
                          onChange={(event) => setToken(event.target.value)}
                          required
                          placeholder="123456789:AA..."
                          className="min-h-[44px] w-full rounded-[10px] border border-[#8E8E93] bg-[#FFFFFF] pl-3.5 pr-12 py-2.5 font-mono text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] hover:border-[#1D1D1F]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowToken((v) => !v)}
                          aria-label={
                            showToken ? "Sembunyikan token" : "Lihat token"
                          }
                          className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-[8px] text-[#6E6E73] hover:bg-[#F5F5F7] hover:text-[#1D1D1F]"
                        >
                          {showToken ? (
                            <EyeSlash
                              size={18}
                              weight="regular"
                              aria-hidden="true"
                            />
                          ) : (
                            <Eye size={18} weight="regular" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                      <p className="text-xs text-[#6E6E73]">
                        Jangan bagikan token bot kepada pelanggan atau pihak luar.
                      </p>
                    </div>

                    <div>
                      <Button type="submit" variant="primary" loading={busy}>
                        Verifikasi dan Hubungkan
                      </Button>
                    </div>
                  </form>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row items-start justify-between gap-3">
                <div>
                  <CardTitle>Aktifkan Layanan Pelanggan</CardTitle>
                  <CardDescription>
                    Saat aktif, bot menjawab pertanyaan layanan, harga, ketersediaan, serta mencatat booking untuk konfirmasi owner.
                  </CardDescription>
                </div>
                {bot?.webhookUrl && <Badge variant="success">Aktif</Badge>}
              </CardHeader>

              <CardContent className="flex flex-col gap-4">
                {bot?.webhookUrl ? (
                  <>
                    <div className="flex flex-col items-center gap-5 rounded-[12px] border border-[#E5E5EA] bg-[#F5F5F7] p-5 sm:flex-row sm:items-start">
                      <div className="shrink-0 rounded-[12px] border border-[#E5E5EA] bg-[#FFFFFF] p-3">
                        <QRCodeSVG
                          value={telegramUrl}
                          size={184}
                          marginSize={4}
                          level="M"
                          title={`QR code bot Telegram ${bot.username}`}
                        />
                      </div>

                      <div className="min-w-0 flex-1 self-center text-center sm:text-left">
                        <p className="text-sm font-semibold text-[#1D1D1F]">
                          {bot.displayName}
                        </p>
                        <p className="mt-1 text-xs text-[#6E6E73]">
                          Pindai QR code atau bagikan tautan di bawah agar pelanggan dapat langsung chat dengan{" "}
                          <span className="font-mono text-[#1D1D1F]">
                            @{bot.username}
                          </span>
                          .
                        </p>
                        <p className="mt-3 break-all rounded-[10px] border border-[#E5E5EA] bg-[#FFFFFF] px-3 py-2 font-mono text-xs font-medium text-[#1D1D1F]">
                          {telegramUrl}
                        </p>
                        <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={copyLink}
                            leftIcon={
                              copied ? (
                                <Check
                                  size={15}
                                  weight="bold"
                                  className="text-[#1B7A32]"
                                />
                              ) : (
                                <Copy size={15} weight="regular" />
                              )
                            }
                          >
                            {copied ? "Tersalin" : "Salin Tautan"}
                          </Button>
                          <a
                            href={telegramUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[10px] bg-[#0066D6] px-4 text-sm font-semibold text-[#FFFFFF] transition-colors hover:bg-[#0052AD]"
                          >
                            <span>Buka di Telegram</span>
                            <ArrowSquareOut
                              size={15}
                              weight="bold"
                              aria-hidden="true"
                            />
                          </a>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E5EA] pt-4">
                      <p className="text-xs text-[#6E6E73]">
                        Webhook aktif menerima pesan masuk secara real-time.
                      </p>
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={busy}
                        onClick={() => void changeWebhook(false)}
                      >
                        Nonaktifkan Penerimaan Pesan
                      </Button>
                    </div>
                  </>
                ) : (
                  <div className="flex flex-col gap-3">
                    <p className="text-sm leading-relaxed text-[#6E6E73]">
                      Pastikan{" "}
                      <code className="rounded bg-[#F5F5F7] px-1.5 py-0.5 font-mono text-xs text-[#1D1D1F]">
                        APP_URL
                      </code>{" "}
                      menggunakan alamat HTTPS publik sebelum mengaktifkan penerimaan pesan Telegram.
                    </p>
                    {bot && (
                      <div>
                        <Button
                          type="button"
                          variant="primary"
                          disabled={busy}
                          loading={busy}
                          leftIcon={<PaperPlaneTilt size={17} weight="fill" />}
                          onClick={() => void changeWebhook(true)}
                        >
                          Aktifkan Penerimaan Pesan
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            {bot && (
              <Card>
                <CardHeader className="flex-row items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <ShieldCheck
                        size={18}
                        weight="regular"
                        aria-hidden="true"
                        className="text-[#007AFF]"
                      />
                      <CardTitle>Akses Owner melalui Telegram (/admin)</CardTitle>
                    </div>
                    <CardDescription>
                      Tautkan akun Telegram pribadi pemilik usaha dengan kode sekali pakai untuk menyetujui atau menolak booking langsung dari chat.
                    </CardDescription>
                  </div>
                  {ownerLink?.linked && <Badge variant="success">Tertaut</Badge>}
                </CardHeader>

                <CardContent className="flex flex-col gap-4">
                  {ownerLink?.linked ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#CBEAD2] bg-[#EBF7EE] p-4">
                      <div>
                        <p className="text-sm font-semibold text-[#1B7A32]">
                          Akun Telegram Owner terhubung
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[#1D1D1F]">
                          ID Telegram:{" "}
                          <span className="font-mono font-semibold">
                            {ownerLink.telegramUserId}
                          </span>{" "}
                          · Kirim{" "}
                          <code className="rounded bg-[#FFFFFF] px-1.5 py-0.5 font-mono text-[11px]">
                            /keluaradmin
                          </code>{" "}
                          di chat bot atau klik tombol di samping untuk mencabut akses.
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={ownerBusy}
                        onClick={() => void revokeOwner()}
                      >
                        Cabut Akses Owner
                      </Button>
                    </div>
                  ) : (
                    <div className="rounded-[12px] border border-[#E5E5EA] bg-[#F5F5F7] p-4 text-xs leading-relaxed text-[#6E6E73]">
                      Belum ada akun Telegram owner yang terhubung. Buat kode sekali pakai di bawah lalu kirim perintahnya dari chat pribadi Anda ke bot.
                    </div>
                  )}

                  <div>
                    <Button
                      type="button"
                      variant="primary"
                      loading={ownerBusy}
                      leftIcon={<Key size={16} weight="bold" />}
                      onClick={() => void generateOwnerCode()}
                    >
                      {ownerLink?.linked
                        ? "Buat Kode Baru (Ganti Akun Owner)"
                        : "Buat Kode Akses Owner"}
                    </Button>
                  </div>

                  {pairing && (
                    <div className="flex flex-col gap-3 rounded-[12px] border border-[#C7DFFF] bg-[#E8F2FF] p-4">
                      <p className="text-xs font-semibold text-[#0066D6]">
                        Kode pairing sekali pakai (berlaku 10 menit, maks {pairing.maxAttempts}x coba)
                      </p>
                      <p className="rounded-[10px] border border-[#C7DFFF] bg-[#FFFFFF] px-3.5 py-2.5 font-mono text-base font-bold tracking-wider text-[#1D1D1F]">
                        /admin {pairing.code}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={copyPairingCode}
                          leftIcon={
                            copiedCode ? (
                              <Check
                                size={15}
                                weight="bold"
                                className="text-[#1B7A32]"
                              />
                            ) : (
                              <Copy size={15} weight="regular" />
                            )
                          }
                        >
                          {copiedCode ? "Tersalin" : "Salin Perintah /admin"}
                        </Button>
                        <a
                          href={pairing.deepLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[10px] bg-[#0066D6] px-4 text-sm font-semibold text-[#FFFFFF] transition-colors hover:bg-[#0052AD]"
                        >
                          <span>Tautkan Langsung di Telegram</span>
                          <ArrowSquareOut
                            size={15}
                            weight="bold"
                            aria-hidden="true"
                          />
                        </a>
                      </div>
                      <p className="text-xs text-[#6E6E73]">
                        Hanya berlaku di chat pribadi bot (bukan grup). Setelah cocok, kode otomatis hangus dan ID Telegram Anda disimpan sebagai owner.
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>

          <TelegramSidebarInfo
            hasBot={Boolean(bot)}
            webhookActive={Boolean(bot?.webhookUrl)}
            ownerLinked={Boolean(ownerLink?.linked)}
          />
        </div>
      </div>

      <AnimatePresence>
      {disconnectModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0 : 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1D1D1F]/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-disconnect-bot-title"
          onClick={() => setDisconnectModalOpen(false)}
        >
          <motion.div
            initial={{ opacity: 0, scale: reduced ? 1 : 0.97, y: reduced ? 0 : 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: reduced ? 1 : 0.97, y: reduced ? 0 : 4 }}
            transition={{ duration: reduced ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-md rounded-[16px] border border-[#E5E5EA] bg-[#FFFFFF] p-6 shadow-[0_16px_40px_rgba(29,29,31,0.14)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <WarningCircle
                  size={20}
                  weight="fill"
                  aria-hidden="true"
                  className="text-[#C81E1E]"
                />
                <h3
                  id="modal-disconnect-bot-title"
                  className="text-lg font-bold text-[#1D1D1F]"
                >
                  Putuskan Koneksi Bot?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDisconnectModalOpen(false)}
                aria-label="Tutup modal konfirmasi"
                className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-[#6E6E73] hover:bg-[#F5F5F7]"
              >
                <X size={18} weight="bold" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-2 text-sm leading-relaxed text-[#6E6E73]">
              Bot <span className="font-mono font-semibold text-[#1D1D1F]">@{bot?.username}</span> akan berhenti melayani pesan pelanggan sampai Anda menghubungkan tokennya kembali.
            </p>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setDisconnectModalOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="button"
                variant="danger"
                loading={busy}
                onClick={() => void disconnect()}
              >
                Ya, Putuskan Koneksi
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </DashboardShell>
  );
}