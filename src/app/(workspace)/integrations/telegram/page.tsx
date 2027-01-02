"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";

type Bot = { id: string; username: string; displayName: string; connected: true; webhookUrl?: string | null };
type OwnerLink = { linked: boolean; telegramUserId: string | null; verifiedAt: string | null; activeCodeExpiresAt: string | null };
type PairingPayload = { code: string; expiresAt: string; maxAttempts: number; deepLink: string };
const messages: Record<string, string> = {
  token_format: "Format token tidak sesuai. Salin seluruh token dari BotFather.",
  token_invalid: "Token ditolak Telegram. Periksa kembali token di BotFather.",
  bot_in_use: "Bot ini sudah terhubung ke usaha lain.",
  telegram_unavailable: "Telegram belum dapat dihubungi. Coba lagi sebentar.",
  save_failed: "Koneksi belum berhasil disimpan. Coba lagi.",
  session: "Sesi berakhir. Masuk kembali dan ulangi.",
  https_required: "APP_URL masih menggunakan HTTP. Siapkan URL HTTPS publik, ubah APP_URL, lalu mulai ulang aplikasi.",
  bot_missing: "Hubungkan bot terlebih dahulu.",
  agent_required: "Simpan konfigurasi AI Agent sebelum mengaktifkan bot.",
  webhook_failed: "Webhook gagal dipasang. Periksa URL HTTPS dan coba lagi.",
  webhook_remove_failed: "Webhook lama belum berhasil dilepas dari Telegram. Coba lagi.",
  database_migration: "Tabel akses owner belum tersedia. Jalankan npm run db:deploy, lalu coba lagi.",
  owner_unavailable: "Server belum dapat membuat kode owner. Periksa koneksi MySQL, kunci enkripsi, dan log Next.js.",
};

async function ownerResponse<T extends { error?: string }>(response: Response, fallback: string): Promise<T> {
  const data = await response.json().catch(() => null) as T | null;
  if (!data || typeof data !== "object") {
    throw new Error("Server tidak mengirim respons yang valid. Periksa log Next.js dan koneksi MySQL.");
  }
  if (!response.ok) throw new Error(messages[data.error || ""] || fallback);
  return data;
}

export default function TelegramIntegrationPage() {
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
  const telegramUrl = bot ? `https://t.me/${bot.username}` : "";

  useEffect(() => {
    Promise.all([
      fetch("/api/telegram/connection", { cache: "no-store" }).then(async response => {
        if (!response.ok) throw new Error("Gagal memuat status koneksi Telegram.");
        return response.json() as Promise<{ bot: Bot | null }>;
      }),
      fetch("/api/telegram/owner", { cache: "no-store" }).then(async response => {
        return ownerResponse<{ owner: OwnerLink | null; error?: string }>(response, "Gagal memuat status akses owner.");
      }),
    ])
      .then(([connData, ownerData]) => {
        setBot(connData.bot);
        setOwnerLink(ownerData.owner);
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  async function connect(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/telegram/connection", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = await response.json() as { bot?: Bot; error?: string };
      if (!response.ok || !data.bot) throw new Error(messages[data.error || ""] || "Koneksi gagal. Coba lagi.");
      setBot(data.bot);
      setToken("");
      router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Koneksi gagal."); }
    finally { setBusy(false); }
  }

  async function disconnect() {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/telegram/connection", { method: "DELETE" });
      if (!response.ok) throw new Error("Gagal memutus koneksi.");
      setBot(null);
      router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Gagal memutus koneksi."); }
    finally { setBusy(false); }
  }

  async function changeWebhook(enable: boolean) {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/telegram/webhook/setup", {
        method: enable ? "POST" : "DELETE",
      });
      const data = await response.json() as { webhookUrl?: string | null; error?: string };
      if (!response.ok) throw new Error(messages[data.error || ""] || "Gagal mengubah webhook.");
      setBot(previous => previous ? { ...previous, webhookUrl: data.webhookUrl } : previous);
      router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Gagal mengubah webhook."); }
    finally { setBusy(false); }
  }

  async function copyLink() {
    if (!telegramUrl) return;
    try {
      await navigator.clipboard.writeText(telegramUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch { setError("Tautan belum dapat disalin. Salin alamat yang tampil secara manual."); }
  }

  async function generateOwnerCode() {
    setOwnerBusy(true); setError("");
    try {
      const response = await fetch("/api/telegram/owner", { method: "POST" });
      const data = await ownerResponse<{ pairing?: PairingPayload; owner?: OwnerLink; error?: string }>(response, "Gagal membuat kode akses owner.");
      if (!data.pairing) throw new Error("Server belum mengirim kode akses owner. Periksa log Next.js.");
      setPairing(data.pairing);
      if (data.owner) setOwnerLink(data.owner);
    } catch (e) { setError(e instanceof Error ? e.message : "Gagal membuat kode akses owner."); }
    finally { setOwnerBusy(false); }
  }

  async function revokeOwner() {
    setOwnerBusy(true); setError("");
    try {
      const response = await fetch("/api/telegram/owner", { method: "DELETE" });
      const data = await ownerResponse<{ owner?: OwnerLink; error?: string }>(response, "Gagal mencabut akses owner.");
      setPairing(null);
      if (data.owner) setOwnerLink(data.owner);
    } catch (e) { setError(e instanceof Error ? e.message : "Gagal mencabut akses owner."); }
    finally { setOwnerBusy(false); }
  }

  async function copyPairingCode() {
    if (!pairing?.code) return;
    try {
      await navigator.clipboard.writeText(`/admin ${pairing.code}`);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2500);
    } catch { setError("Kode pairing belum dapat disalin. Salin secara manual."); }
  }

  return <DashboardShell title="Telegram Bot"><div className="mx-auto flex max-w-3xl flex-col gap-5">
    <div><p className="font-mono text-xs font-semibold uppercase text-[#0066D6]">Langkah 4 dari 4</p>
      <h1 className="mt-1 text-xl font-bold">{bot ? "Bot Telegram Anda" : "Hubungkan Bot Telegram"}</h1>
      <p className="mt-2 text-sm text-[#6E6E73]">{bot ? "Kelola koneksi dan akses pelanggan ke bot Telegram Anda." : "Hubungkan bot milik Anda untuk menyiapkan layanan pelanggan di Telegram."}</p>
    </div>
    {error && <p role="alert" className="rounded-xl bg-[#FFF1F0] p-4 text-sm text-[#B42318]">{error}</p>}
    {!loading && !bot && <Card><CardHeader><CardTitle>1. Buat bot di Telegram</CardTitle></CardHeader><CardContent className="space-y-3 text-sm">
      <p>Buka BotFather, kirim <code>/newbot</code>, masukkan nama bot dan username unik berakhiran <code>bot</code>. BotFather akan memberi token API.</p>
      <a className="font-semibold text-[#0066D6] underline" href="https://t.me/BotFather" target="_blank" rel="noopener noreferrer">Buka @BotFather</a>
    </CardContent></Card>}
    <Card><CardHeader><CardTitle>{bot ? "Koneksi Bot Telegram" : "2. Hubungkan ke BPAI"}</CardTitle></CardHeader><CardContent>
      {loading ? <p role="status" className="text-sm">Memeriksa koneksi...</p> : <>
        {bot ? <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#B7E4C0] bg-[#EBF7EE] p-4">
          <div><p className="text-sm font-semibold text-[#1B7A32]">Bot terhubung</p>
            <p className="mt-1 font-medium text-[#1D1D1F]">{bot.displayName}</p>
            <p className="text-sm text-[#6E6E73]">@{bot.username}</p></div>
          <Button type="button" variant="secondary" disabled={busy} onClick={disconnect}>Putuskan koneksi</Button>
        </div> : <form onSubmit={connect} className="space-y-3">
          <label htmlFor="telegram-token" className="block text-sm font-medium">Token dari BotFather</label>
          <div className="flex gap-2"><input id="telegram-token" type={showToken ? "text" : "password"} autoComplete="off"
            value={token} onChange={event => setToken(event.target.value)} required placeholder="123456789:AA..."
            className="min-w-0 flex-1 rounded-lg border border-[#8E8E93] p-3 font-mono text-sm" />
            <button type="button" onClick={() => setShowToken(v => !v)} className="rounded-lg border px-3 text-sm">{showToken ? "Sembunyikan" : "Lihat"}</button></div>
          <p className="text-xs text-[#6E6E73]">Token dikirim ke server untuk diverifikasi dengan Telegram dan disimpan terenkripsi. Jangan bagikan token kepada pelanggan.</p>
          <Button type="submit" loading={busy}>Verifikasi dan hubungkan</Button>
        </form>
        }
      </>}
    </CardContent></Card>
    <Card><CardHeader><CardTitle>{bot ? "Aktifkan layanan pelanggan" : "3. Aktifkan layanan pelanggan"}</CardTitle></CardHeader><CardContent className="space-y-4">
      {bot?.webhookUrl ? <>
        <div className="rounded-xl border border-[#B7E4C0] bg-[#EBF7EE] p-4">
          <p className="text-sm font-semibold text-[#1B7A32]">Bot aktif menerima pesan pelanggan</p>
          <p className="mt-1 text-sm text-[#4B5563]">Bagikan QR code atau tautan ini agar pelanggan dapat membuka bot Telegram Anda.</p>
        </div>
        <div className="flex flex-col items-center gap-5 rounded-xl border border-[#E5E5EA] bg-[#FAFAFC] p-5 sm:flex-row sm:items-start">
          <div className="shrink-0 rounded-xl border border-[#E5E5EA] bg-white p-3 shadow-sm">
            <QRCodeSVG value={telegramUrl} size={196} marginSize={4} level="M"
              title={`QR code bot Telegram ${bot.username}`} />
          </div>
          <div className="min-w-0 flex-1 self-center text-center sm:text-left">
            <p className="text-sm font-semibold text-[#1D1D1F]">{bot.displayName}</p>
            <p className="mt-1 text-sm text-[#6E6E73]">Pindai untuk mulai chat dengan @{bot.username}</p>
            <p className="mt-4 break-all rounded-lg border border-[#E5E5EA] bg-white px-3 py-2 font-mono text-sm text-[#1D1D1F]">{telegramUrl}</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
              <Button type="button" variant="secondary" onClick={copyLink}>{copied ? "Tautan tersalin" : "Salin tautan"}</Button>
              <a href={telegramUrl} target="_blank" rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center rounded-lg bg-[#0066D6] px-4 text-sm font-semibold text-white hover:bg-[#0052AD]">
                Buka bot di Telegram
              </a>
            </div>
          </div>
        </div>
        <p className="text-xs text-[#6E6E73]">Bot menjawab pertanyaan layanan, harga, ketersediaan, serta mencatat booking ke Google Sheet untuk konfirmasi owner.</p>
        <Button type="button" variant="secondary" disabled={busy} onClick={() => changeWebhook(false)}>
          Nonaktifkan penerimaan pesan
        </Button>
      </> : <>
        <p className="text-sm text-[#6E6E73]">Siapkan alamat HTTPS publik dan set APP_URL ke alamat tersebut. Bot akan melayani pelanggan dan meneruskan konfirmasi booking ke owner.</p>
        {bot && <Button type="button" disabled={busy} onClick={() => changeWebhook(true)}>Aktifkan penerimaan pesan</Button>}
      </>}
    </CardContent></Card>
    {bot && <Card><CardHeader><CardTitle>Akses Owner melalui Telegram (/admin)</CardTitle></CardHeader><CardContent className="space-y-4">
      <p className="text-sm text-[#6E6E73]">Tautkan akun Telegram pribadi pemilik usaha memakai kode sekali pakai (bukan password akun). Owner dapat bertanya tentang seluruh tab spreadsheet dan menyetujui atau menolak booking langsung dari Telegram.</p>
      {ownerLink?.linked ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#B7E4C0] bg-[#EBF7EE] p-4">
        <div>
          <p className="text-sm font-semibold text-[#1B7A32]">Akun Telegram Owner terhubung</p>
          <p className="mt-1 text-xs text-[#4B5563]">ID Telegram: {ownerLink.telegramUserId} · Kirim <code>/keluaradmin</code> di chat pribadi bot atau klik tombol di samping untuk mencabut akses.</p>
        </div>
        <Button type="button" variant="secondary" disabled={ownerBusy} onClick={revokeOwner}>Cabut akses owner</Button>
      </div> : <div className="rounded-xl border border-[#E5E5EA] bg-[#FAFAFC] p-4 text-sm text-[#4B5563]">
        Belum ada akun Telegram owner yang terhubung. Buat kode sekali pakai di bawah lalu buka tautan Telegram dari chat pribadi Anda.
      </div>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" loading={ownerBusy} onClick={generateOwnerCode}>
          {ownerLink?.linked ? "Buat kode baru (ganti akun owner)" : "Buat kode akses owner"}
        </Button>
      </div>
      {pairing && <div className="space-y-3 rounded-xl border border-[#B7D5FA] bg-[#F2F7FF] p-4">
        <p className="text-sm font-semibold text-[#004A9F]">Kode pairing sekali pakai (berlaku 10 menit, maks {pairing.maxAttempts}x coba)</p>
        <p className="rounded-lg border border-[#D4E4FA] bg-white px-3 py-2 font-mono text-base font-bold tracking-wider text-[#1D1D1F]">/admin {pairing.code}</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={copyPairingCode}>{copiedCode ? "Perintah tersalin" : "Salin perintah /admin"}</Button>
          <a href={pairing.deepLink} target="_blank" rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center rounded-lg bg-[#0066D6] px-4 text-sm font-semibold text-white hover:bg-[#0052AD]">
            Tautkan langsung di Telegram
          </a>
        </div>
        <p className="text-xs text-[#4B5563]">Hanya berlaku di chat pribadi bot (bukan grup). Setelah cocok, kode otomatis hangus dan ID Telegram Anda disimpan sebagai owner.</p>
      </div>}
    </CardContent></Card>}
  </div></DashboardShell>;
}
