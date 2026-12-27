"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowCounterClockwise,
  ArrowsClockwise,
  CheckCircle,
  PaperPlaneRight,
  PaperPlaneTilt,
} from "@phosphor-icons/react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input, Textarea } from "@/components/ui/Input";
import { useWorkspace } from "@/context/WorkspaceContext";
import { RealAgentSetup } from "@/components/agents/RealAgentSetup";
import { type AgentConfig } from "@/lib/mock-data";
import { cn } from "@/lib/cn";

type ToneOption = {
  value: AgentConfig["tone"];
  label: string;
};

const TONE_OPTIONS: ToneOption[] = [
  { value: "santai_sopan", label: "Ramah & Santai" },
  { value: "ramah_formal", label: "Formal" },
  { value: "ringkas_langsung", label: "Singkat" },
];

interface MiniChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  trace?: string;
}

const DEFAULT_RULES_TEXT = `1. Jam operasional toko: 09:00 - 23:00 WIB.
2. Selalu cek ketersediaan unit di tab Data_PS sebelum mengonfirmasi jadwal.
3. Sebelum mencatat booking baru, wajib minta nama lengkap, durasi sewa, dan nomor HP aktif pelanggan.
4. Informasikan total tarif berdasarkan tarif per jam sebelum menyimpan ke tab Penyewaan.`;

const INITIAL_MINI_CHAT: MiniChatMessage[] = [
  {
    id: "m1",
    role: "user",
    content: "Halo min, PS5 buat jam 20:00 malam ini ada yang kosong?",
  },
  {
    id: "m2",
    role: "assistant",
    trace: "check_availability -> Data_PS",
    content:
      "Siap Kak Budi! Unit PS5-01 dan PS5-02 masih tersedia pukul 20:00 WIB dengan tarif Rp15.000/jam. Kalau mau lanjut booking 2 jam, boleh infokan nomor HP aktifnya?",
  },
];

export default function AgentConfigPage() {
  const { sheetsSource } = useWorkspace();
  return sheetsSource.file ? <RealAgentSetup /> : <DemoAgentConfig />;
}

function DemoAgentConfig() {
  const {
    agentConfig,
    activePreset,
    isAgentConfigured,
    availableUnitsCount,
    updateAgentConfig,
  } = useWorkspace();

  const [mobileTab, setMobileTab] = useState<"settings" | "chat">("settings");
  const [assistantName, setAssistantName] = useState(
    agentConfig.name || "Asisten Rental PS Nusantara"
  );
  const [tone, setTone] = useState<AgentConfig["tone"]>(agentConfig.tone);
  const [rulesText, setRulesText] = useState(
    agentConfig.systemInstructions || DEFAULT_RULES_TEXT
  );
  const [toolsState, setToolsState] = useState({
    check_availability: true,
    create_booking: true,
    update_status: true,
  });
  const [savedToast, setSavedToast] = useState(false);

  const [chatMessages, setChatMessages] = useState<MiniChatMessage[]>(INITIAL_MINI_CHAT);
  const [chatInput, setChatInput] = useState("");

  function handleSaveConfig(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const updated: AgentConfig = {
      ...agentConfig,
      name: assistantName.trim() || "Asisten Rental PS Nusantara",
      tone,
      systemInstructions: rulesText.trim() || DEFAULT_RULES_TEXT,
      tools: [
        {
          name: "check_availability",
          label: "Cek Ketersediaan Unit",
          description: "Membaca tab Data_PS dan Penyewaan untuk memeriksa unit kosong.",
          targetSheets: ["Data_PS", "Penyewaan"],
          enabled: toolsState.check_availability,
        },
        {
          name: "create_booking",
          label: "Catat Booking Baru",
          description: "Menyimpan data pelanggan dan transaksi booking baru.",
          targetSheets: ["Pelanggan", "Penyewaan"],
          enabled: toolsState.create_booking,
        },
        {
          name: "update_status",
          label: "Ubah Status atau Batalkan",
          description: "Memperbarui kolom status_sewa saat jadwal berubah atau dibatalkan.",
          targetSheets: ["Penyewaan"],
          enabled: toolsState.update_status,
        },
      ],
    };

    updateAgentConfig(updated);
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 3500);
  }

  function handleSendMiniChat(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed) return;

    const lower = trimmed.toLowerCase();
    const isBookingIntent =
      lower.includes("booking") ||
      lower.includes("sewa") ||
      lower.includes("08") ||
      lower.includes("jam");

    const tonePrefix =
      tone === "ramah_formal"
        ? "Baik, terima kasih."
        : tone === "ringkas_langsung"
        ? "Tercatat."
        : "Siap Kak!";

    const replyMessage: MiniChatMessage = isBookingIntent
      ? {
          id: `a_${Date.now()}`,
          role: "assistant",
          trace: toolsState.create_booking
            ? `create_booking -> ${activePreset.bookingSheetName}`
            : `check_availability -> ${activePreset.resourceSheetName}`,
          content: `${tonePrefix} Unit PS5-01 tersedia (${availableUnitsCount} unit kosong saat ini). Total biaya Rp30.000 untuk 2 jam. Mohon konfirmasi nama lengkap dan nomor HP aktif agar booking segera dicatat.`,
        }
      : {
          id: `a_${Date.now()}`,
          role: "assistant",
          trace: `check_availability -> ${activePreset.resourceSheetName}`,
          content: `${tonePrefix} Saat ini tersedia ${availableUnitsCount} unit siap pakai (PS5 Rp15.000/jam dan PS4 Pro Rp10.000/jam). Silakan sebutkan tipe konsol dan jam mulai yang diinginkan.`,
        };

    setChatMessages((prev) => [
      ...prev,
      { id: `u_${Date.now()}`, role: "user", content: trimmed },
      replyMessage,
    ]);
    setChatInput("");
  }

  function handleResetMiniChat() {
    setChatMessages(INITIAL_MINI_CHAT);
    setChatInput("");
  }

  const toolItems: Array<{
    key: keyof typeof toolsState;
    title: string;
    meta: string;
    description: string;
  }> = [
    {
      key: "check_availability",
      title: "Cek Ketersediaan Unit",
      meta: `${activePreset.resourceSheetName}, ${activePreset.bookingSheetName}`,
      description: "Memeriksa daftar konsol kosong sebelum menawarkan jam sewa.",
    },
    {
      key: "create_booking",
      title: "Catat Booking Baru",
      meta: `${activePreset.customerSheetName}, ${activePreset.bookingSheetName}`,
      description: "Menulis baris pelanggan dan transaksi booking baru ke Google Sheets.",
    },
    {
      key: "update_status",
      title: "Ubah Status atau Batalkan",
      meta: "status_sewa",
      description: "Memperbarui status transaksi saat pelanggan mengubah atau membatalkan jadwal.",
    },
  ];

  return (
    <DashboardShell title="AI Agent">
      <div className="mx-auto flex max-w-6xl flex-col gap-5">
        {/* Header Langkah */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-mono text-xs font-semibold tracking-wider text-[#0066D6] uppercase">
              Langkah 3 dari 4
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-[#1D1D1F]">
              Konfigurasi AI Agent
            </h2>
            <p className="mt-1 text-sm text-[#6E6E73]">
              Atur identitas, gaya bahasa, aturan operasional, dan alat otomasi yang boleh dijalankan bot Telegram.
            </p>
          </div>
          {isAgentConfigured && (
            <Badge variant="success">Konfigurasi Tersimpan</Badge>
          )}
        </div>

        {/* Toast Sukses Simpan */}
        {savedToast && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-between gap-3 rounded-[12px] border border-[#CBEAD2] bg-[#EBF7EE] px-4 py-3 text-sm font-medium text-[#1B7A32]"
          >
            <span className="inline-flex items-center gap-2">
              <CheckCircle size={18} weight="fill" aria-hidden="true" className="shrink-0" />
              <span>Konfigurasi AI Agent berhasil disimpan dan siap diuji.</span>
            </span>
          </div>
        )}

        {/* Tab Mobile / Tablet (< lg) */}
        <div
          role="tablist"
          aria-label="Mode tampilan AI Agent"
          className="grid grid-cols-2 gap-1 rounded-[12px] border border-[#E5E5EA] bg-[#F5F5F7] p-1 lg:hidden"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === "settings"}
            onClick={() => setMobileTab("settings")}
            className={cn(
              "min-h-[44px] rounded-[9px] text-sm font-semibold transition-colors",
              mobileTab === "settings"
                ? "bg-[#FFFFFF] text-[#0066D6] shadow-xs"
                : "text-[#6E6E73] hover:text-[#1D1D1F]"
            )}
          >
            Pengaturan
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === "chat"}
            onClick={() => setMobileTab("chat")}
            className={cn(
              "min-h-[44px] rounded-[9px] text-sm font-semibold transition-colors",
              mobileTab === "chat"
                ? "bg-[#FFFFFF] text-[#0066D6] shadow-xs"
                : "text-[#6E6E73] hover:text-[#1D1D1F]"
            )}
          >
            Simulasi Chat
          </button>
        </div>

        {/* Split 2 Kolom Desktop (Kiri 55% -> 7/12, Kanan 45% -> 5/12) */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
          {/* Kiri: Form Konfigurasi */}
          <form
            onSubmit={handleSaveConfig}
            className={cn(
              "flex flex-col gap-5 lg:col-span-7",
              mobileTab !== "settings" && "hidden lg:flex"
            )}
          >
            <Card>
              <CardHeader>
                <CardTitle>Identitas &amp; Gaya Bahasa</CardTitle>
                <CardDescription>
                  Menentukan nama tampilan dan nada komunikasi bot saat membalas pelanggan di Telegram.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-5">
                <Input
                  id="agent-name"
                  label="Nama Asisten Bot"
                  value={assistantName}
                  onChange={(e) => setAssistantName(e.target.value)}
                  placeholder="Contoh: Asisten Rental PS Nusantara"
                  required
                />

                {/* Segmented Control Gaya Bahasa */}
                <fieldset className="flex flex-col gap-1.5">
                  <legend className="text-sm font-medium text-[#1D1D1F]">
                    Gaya Bahasa
                  </legend>
                  <div className="grid grid-cols-3 gap-1.5 rounded-[12px] border border-[#E5E5EA] bg-[#F5F5F7] p-1">
                    {TONE_OPTIONS.map((opt) => {
                      const active = tone === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setTone(opt.value)}
                          aria-pressed={active}
                          className={cn(
                            "min-h-[44px] rounded-[9px] px-2.5 text-xs font-semibold transition-colors sm:text-sm",
                            active
                              ? "bg-[#FFFFFF] text-[#0066D6] border border-[#E5E5EA]"
                              : "text-[#6E6E73] hover:text-[#1D1D1F]"
                          )}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                <Textarea
                  id="agent-rules"
                  label="Aturan Operasional Bot"
                  rows={5}
                  value={rulesText}
                  onChange={(e) => setRulesText(e.target.value)}
                  helperText="Cantumkan jam operasional, syarat verifikasi nama & nomor HP, serta ketentuan durasi sewa."
                  required
                />
              </CardContent>
            </Card>

            {/* Kemampuan Bot (Tools) */}
            <Card>
              <CardHeader>
                <CardTitle>Kemampuan Bot (Tools)</CardTitle>
                <CardDescription>
                  Aktifkan fungsi yang boleh dipanggil AI Agent terhadap spreadsheet Anda.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col divide-y divide-[#E5E5EA]">
                {toolItems.map((tool) => {
                  const enabled = toolsState[tool.key];
                  return (
                    <div
                      key={tool.key}
                      className="flex items-start justify-between gap-4 py-3.5 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-[#1D1D1F]">
                            {tool.title}
                          </p>
                          <span className="rounded-[6px] bg-[#F5F5F7] px-2 py-0.5 font-mono text-[11px] font-medium text-[#6E6E73]">
                            {tool.meta}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[#6E6E73]">
                          {tool.description}
                        </p>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        aria-label={`Aktifkan ${tool.title}`}
                        onClick={() =>
                          setToolsState((prev) => ({
                            ...prev,
                            [tool.key]: !prev[tool.key],
                          }))
                        }
                        className={cn(
                          "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors",
                          enabled ? "bg-[#007AFF]" : "bg-[#E5E5EA]"
                        )}
                      >
                        <span
                          className={cn(
                            "inline-block h-5 w-5 rounded-full bg-[#FFFFFF] transition-transform",
                            enabled ? "translate-x-6" : "translate-x-1"
                          )}
                        />
                      </button>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            {/* Aksi Simpan & Lanjut */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button type="submit" variant="primary">
                Simpan Konfigurasi
              </Button>
              <Link
                href="/integrations/telegram"
                className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] border border-[#8E8E93] bg-[#FFFFFF] px-4 py-2.5 text-sm font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors"
              >
                Lanjut ke Telegram Bot
              </Link>
            </div>
          </form>

          {/* Kanan: Mini Simulasi Chat Interaktif */}
          <Card
            padded={false}
            className={cn(
              "flex flex-col overflow-hidden lg:col-span-5 lg:sticky lg:top-[84px]",
              mobileTab !== "chat" && "hidden lg:flex"
            )}
          >
            <div className="flex items-center justify-between gap-3 border-b border-[#E5E5EA] px-4 py-3.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  aria-hidden="true"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E8F2FF] text-[#007AFF]"
                >
                  <PaperPlaneTilt size={18} weight="fill" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#1D1D1F]">
                    {assistantName || "Asisten Rental PS Nusantara"}
                  </p>
                  <p className="text-xs text-[#6E6E73]">
                    Pratinjau respons Telegram
                  </p>
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleResetMiniChat}
                leftIcon={<ArrowCounterClockwise size={15} weight="bold" />}
              >
                Reset Chat
              </Button>
            </div>

            <div className="flex max-h-[420px] min-h-[300px] flex-col gap-3 overflow-y-auto bg-[#F5F5F7]/60 p-4">
              {chatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={cn(
                    "flex flex-col gap-1.5",
                    msg.role === "user" ? "items-end" : "items-start"
                  )}
                >
                  {msg.trace && (
                    <span className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#C7DFFF] bg-[#E8F2FF] px-2.5 py-1 font-mono text-[11px] font-medium text-[#0066D6]">
                      <ArrowsClockwise size={12} weight="bold" aria-hidden="true" />
                      <span>{msg.trace}</span>
                    </span>
                  )}
                  <div
                    className={cn(
                      "max-w-[90%] rounded-[12px] px-3.5 py-2.5 text-xs leading-relaxed",
                      msg.role === "user"
                        ? "bg-[#0066D6] text-[#FFFFFF]"
                        : "border border-[#E5E5EA] bg-[#FFFFFF] text-[#1D1D1F]"
                    )}
                  >
                    {msg.content}
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleSendMiniChat}
              className="flex items-end gap-2 border-t border-[#E5E5EA] bg-[#FFFFFF] p-3"
            >
              <div className="flex-1">
                <label htmlFor="mini-chat-input" className="sr-only">
                  Ketik pesan uji coba Telegram
                </label>
                <input
                  id="mini-chat-input"
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ketik pesan uji coba booking..."
                  className="min-h-[44px] w-full rounded-[10px] border border-[#8E8E93] bg-[#FFFFFF] px-3.5 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] hover:border-[#1D1D1F]"
                />
              </div>
              <Button
                type="submit"
                variant="primary"
                aria-label="Kirim pesan uji coba"
                className="px-3.5"
              >
                <PaperPlaneRight size={18} weight="fill" aria-hidden="true" />
                <span className="sr-only">Kirim</span>
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </DashboardShell>
  );
}
