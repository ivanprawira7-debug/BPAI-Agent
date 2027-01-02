"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowCounterClockwise,
  ArrowsClockwise,
  CaretDown,
  ChatCircleDots,
  CheckCircle,
  PaperPlaneTilt,
} from "@phosphor-icons/react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { useWorkspace } from "@/context/WorkspaceContext";
import { cn } from "@/lib/cn";

interface TraceEntry {
  id: string;
  toolName: string;
  target: string;
  timestampWib: string;
  payload: Record<string, unknown>;
}

interface SimChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  traceLabel?: string;
}

const REAL_WELCOME: SimChatMessage[] = [{
  id: "real_welcome", role: "assistant", timestamp: "Sekarang",
  content: "Halo! Tanyakan layanan, harga, atau ketersediaan. Jawaban dibaca dari Google Sheet asli tanpa mengubah datanya.",
}];
const realErrors: Record<string, string> = {
  agent_required: "Konfigurasi AI Agent belum tersimpan.",
  agent_invalid: "Pesan kosong atau terlalu panjang. Maksimal 1000 karakter.",
  reconnect: "Izin Google Sheets berakhir. Hubungkan ulang akun Google.",
  gemini_quota: "Kuota Gemini tercapai. Coba lagi nanti.",
  gemini_request: "Gemini menolak permintaan. Periksa model dan pemetaan kolom.",
  ai_unavailable: "AI Service tidak merespons. Periksa terminal Python.",
  test_failed: "Pembacaan Google Sheet gagal. Periksa pemetaan kolom dan log AI Service.",
};

function storedMessage(message: { id: string; role: "user" | "assistant"; content: string; timestamp: string }): SimChatMessage {
  const date = new Date(message.timestamp);
  return { ...message, timestamp: Number.isNaN(date.getTime()) ? "Sekarang" : date.toLocaleTimeString("id-ID", {
    timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hour12: false,
  }).replace(".", ":") + " WIB" };
}

function nowWib(): string {
  const t = new Date().toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return `${t.replace(".", ":")} WIB`;
}

export default function SimulatorPage() {
  const reduced = useReducedMotion();
  const {
    businessProfile,
    sheetsSource,
  } = useWorkspace();

  const [realMessages, setRealMessages] = useState<SimChatMessage[]>([]);
  const [archives, setArchives] = useState<{ id: string; lastMessageAt: string }[]>([]);
  const [viewingArchive, setViewingArchive] = useState<string | null>(null);
  const [realHistoryLoading, setRealHistoryLoading] = useState(true);
  const [realError, setRealError] = useState("");

  const [mobileTab, setMobileTab] = useState<"chat" | "inspector">("chat");
  const [traces, setTraces] = useState<TraceEntry[]>([]);
  const [expandedTraceId, setExpandedTraceId] = useState<string | null>(null);
  const [inputText, setInputText] = useState("");

  const displayedMessages = realMessages.length ? realMessages : REAL_WELCOME;

  React.useEffect(() => {
    if (!sheetsSource.file) return;
    let live = true;
    fetch("/api/simulator/real", { cache: "no-store" }).then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "failed");
      if (live) {
        setRealMessages((data.messages || []).map(storedMessage));
        setArchives(data.archives || []);
      }
    }).catch(() => { if (live) setRealError("Riwayat chat belum dapat dimuat dari database."); })
      .finally(() => { if (live) setRealHistoryLoading(false); });
    return () => { live = false; };
  }, [sheetsSource.file]);

  const bottom = useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const panel = bottom.current?.parentElement;
    if (panel) panel.scrollTop = panel.scrollHeight;
  }, [displayedMessages]);
  const [busy, setBusy] = useState(false);

  async function processUserPrompt(promptText: string) {
    const trimmed = promptText.trim();
    if (busy || realHistoryLoading || viewingArchive || !trimmed || !sheetsSource.agentConfigured) return;

      const id = `real_pending_${Date.now()}`;
      setRealMessages(prev => [...prev, { id, role: "user", content: trimmed, timestamp: nowWib() }]);
      setInputText(""); setBusy(true); setRealError("");
      try {
        const response = await fetch("/api/simulator/real", { method: "POST",
          headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: trimmed }) });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "failed");
        setRealMessages(prev => [...prev.filter(item => item.id !== id),
          ...data.messages.map(storedMessage)]);
        const timeLabel = nowWib();
        setTraces((data.actions || []).map((action: { tool: string; success: boolean; error: string | null }, index: number) => ({
          id: `real_${Date.now()}_${index}`, toolName: action.tool,
          target: action.success ? "Google Sheet asli" : (action.error || "Gagal"),
          timestampWib: timeLabel, payload: { success: action.success, error: action.error },
        })));
      } catch (error) {
        const kind = error instanceof Error ? error.message : "failed";
        setRealMessages(prev => prev.filter(item => item.id !== id));
        setRealError(realErrors[kind] || "Pesan belum dapat diproses. Coba lagi.");
      } finally { setBusy(false); }
  }

  function handleFormSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    processUserPrompt(inputText);
  }

  async function handleResetConversation() {
      if (viewingArchive) { await loadHistory(); return; }
      setBusy(true); setRealError("");
      try {
        const response = await fetch("/api/simulator/real", { method: "DELETE" });
        if (!response.ok) throw new Error("Gagal memulai percakapan baru.");
        setRealMessages([]); setTraces([]); setInputText("");
        setArchives([]);
      } catch { setRealError("Gagal memulai percakapan baru."); }
      finally { setBusy(false); }
      return;
  }

  async function loadHistory(archiveId?: string) {
    setRealHistoryLoading(true); setRealError("");
    try {
      const query = archiveId ? `?archive=${encodeURIComponent(archiveId)}` : "";
      const response = await fetch(`/api/simulator/real${query}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error("Riwayat chat belum dapat dimuat.");
      setRealMessages((data.messages || []).map(storedMessage));
      setArchives(data.archives || []);
      setViewingArchive(archiveId || null);
      setTraces([]);
    } catch { setRealError("Riwayat chat belum dapat dimuat."); }
    finally { setRealHistoryLoading(false); }
  }

  const realScenarios = ["Apa saja produk atau layanan yang tersedia?", "Berapa harga produk atau layanan yang tersedia?", "Apakah masih tersedia untuk hari ini?"];

  if (!sheetsSource.file) {
    return <DashboardShell title="Simulasi Chat">
      <div className="mx-auto max-w-3xl py-6">
        <EmptyState
          icon={<ChatCircleDots size={28} weight="regular" />}
          title="Simulasi Chat belum siap"
          description="Hubungkan Google Sheets, analisis datanya, lalu atur AI Agent agar Anda bisa mencoba percakapan pelanggan berdasarkan data usaha yang sebenarnya."
          action={<Link href="/integrations/sheets"
            className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] bg-[#0066D6] px-4 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#0052AD] transition-colors">
            Hubungkan Google Sheets
          </Link>}
        />
      </div>
    </DashboardShell>;
  }

  return (
    <DashboardShell title="Simulasi Chat">
      <div className="mx-auto flex max-w-6xl flex-col gap-5">
        {/* Bar Header Simulasi */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-xl font-bold tracking-tight text-[#1D1D1F]">
              Simulasi Chat
            </h2>
            <Badge variant="info">Google Sheet asli · Baca saja</Badge>
          </div>
          <Button
            variant="secondary"
            size="sm"
            disabled={busy} onClick={handleResetConversation}
            leftIcon={<ArrowCounterClockwise size={16} weight="bold" />}
          >
            {viewingArchive ? "Kembali ke Chat Aktif" : "Percakapan Baru"}
          </Button>
        </div>

        {!sheetsSource.agentConfigured && <p role="status" className="rounded-xl border border-[#C7DFFF] bg-[#E8F2FF] px-4 py-3 text-sm">Analisis dan setujui skema spreadsheet terlebih dahulu agar AI Agent dapat menjawab pesan.</p>}
        {realError && <p role="alert" className="rounded-xl bg-[#FFF1F0] px-4 py-3 text-sm text-[#B42318]">{realError}</p>}
        {archives.length > 0 && <details className="rounded-xl border border-[#E5E5EA] bg-white p-3 text-sm">
          <summary className="cursor-pointer font-semibold text-[#1D1D1F]">Riwayat percakapan tersimpan ({archives.length})</summary>
          <div className="mt-3 flex flex-wrap gap-2">
            {archives.map(item => <button key={item.id} type="button" disabled={busy || realHistoryLoading}
              onClick={() => loadHistory(item.id)}
              className={cn("rounded-lg border px-3 py-2 text-xs", viewingArchive === item.id ? "border-[#0066D6] bg-[#E8F2FF] text-[#0066D6]" : "border-[#E5E5EA] text-[#1D1D1F]")}>Sesi {new Date(item.lastMessageAt).toLocaleString("id-ID")}</button>)}
          </div>
        </details>}
        {viewingArchive && <p className="text-xs text-[#6E6E73]">Riwayat ini hanya untuk dibaca. Pilih Kembali ke Chat Aktif untuk mengirim pesan baru.</p>}

        {/* Tab Mobile / Tablet (< lg) */}
        <div
          role="tablist"
          aria-label="Mode tampilan simulasi"
          className="grid grid-cols-2 gap-1 rounded-[12px] border border-[#E5E5EA] bg-[#F5F5F7] p-1 lg:hidden"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === "chat"}
            onClick={() => setMobileTab("chat")}
            className={cn(
              "min-h-[44px] rounded-[9px] text-sm font-semibold transition-colors",
              mobileTab === "chat"
                ? "bg-[#FFFFFF] text-[#0066D6]"
                : "text-[#6E6E73] hover:text-[#1D1D1F]"
            )}
          >
            Percakapan
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === "inspector"}
            onClick={() => setMobileTab("inspector")}
            className={cn(
              "min-h-[44px] rounded-[9px] text-sm font-semibold transition-colors",
              mobileTab === "inspector"
                ? "bg-[#FFFFFF] text-[#0066D6]"
                : "text-[#6E6E73] hover:text-[#1D1D1F]"
            )}
          >
            Log &amp; Sheets
          </button>
        </div>

        {/* Split 2 Kolom Desktop (Kiri 58% / Kanan 42%) */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,58fr)_minmax(0,42fr)] lg:items-start">
          {/* Kolom Kiri: Kartu Chat Interaktif */}
          <Card
            padded={false}
            className={cn(
              "flex flex-col overflow-hidden",
              mobileTab !== "chat" && "hidden lg:flex"
            )}
          >
            {/* Header Chat */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E5EA] px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E8F2FF] text-[#007AFF]"
                >
                  <PaperPlaneTilt size={20} weight="fill" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#1D1D1F]">
                    {`AI Agent ${businessProfile.name}`}
                  </p>
                  <p className="truncate text-xs text-[#6E6E73]">
                    Data Google Sheet{" "}
                    <span className="font-mono font-medium text-[#1D1D1F]">
                      {sheetsSource.file?.title}
                    </span>
                  </p>
                </div>
              </div>
              <Badge variant="success">Baca Saja</Badge>
            </div>

            {/* Bar Skenario Cepat */}
            <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E5EA] bg-[#F5F5F7] px-5 py-3">
              <span className="text-xs font-semibold text-[#6E6E73]">
                Pertanyaan Cepat:
              </span>
              {realScenarios.map((scenario) => (
                <button
                  key={scenario}
                  type="button"
                disabled={busy || realHistoryLoading || !!viewingArchive || !sheetsSource.agentConfigured} onClick={() => processUserPrompt(scenario)}
                  className="inline-flex min-h-[44px] items-center rounded-[10px] border border-[#8E8E93] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#1D1D1F] hover:border-[#007AFF] hover:bg-[#E8F2FF] hover:text-[#0066D6] transition-colors"
                >
                  {scenario}
                </button>
              ))}
            </div>

            {/* Area Pesan */}
            <div className="flex min-h-[380px] max-h-[520px] flex-col gap-3.5 overflow-y-auto bg-[#FFFFFF] p-5">
              {realHistoryLoading ? <p role="status" className="text-sm text-[#6E6E73]">Memuat riwayat percakapan...</p> : displayedMessages.map((msg) => (
                <motion.div key={msg.id} initial={{ opacity: 0, y: reduced ? 0 : 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }} className="flex flex-col gap-2">
                  {msg.traceLabel && (
                    <div className="flex justify-center">
                      <span className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#C7DFFF] bg-[#E8F2FF] px-3 py-1 font-mono text-[11px] font-medium text-[#0066D6]">
                        <ArrowsClockwise size={13} weight="bold" aria-hidden="true" />
                        <span>{msg.traceLabel}</span>
                      </span>
                    </div>
                  )}
                  <div
                    className={cn(
                      "flex flex-col",
                      msg.role === "user" ? "items-end" : "items-start"
                    )}
                  >
                    <div
                      className={cn(
                        "max-w-[88%] whitespace-pre-wrap break-words rounded-[14px] px-4 py-3 text-sm leading-relaxed",
                        msg.role === "user"
                          ? "bg-[#0066D6] text-[#FFFFFF]"
                          : "border border-[#E5E5EA] bg-[#F5F5F7] text-[#1D1D1F]"
                      )}
                    >
                      {msg.content}
                    </div>
                    <span className="mt-1 px-1 text-[11px] text-[#6E6E73]">
                      {msg.timestamp}
                    </span>
                  </div>
                </motion.div>
              ))}
              <AnimatePresence>
                {busy && (
                  <motion.div
                    initial={{ opacity: 0, y: reduced ? 0 : 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: reduced ? 0 : 0.16 }}
                    aria-label="AI Agent sedang menyiapkan jawaban"
                    className="flex w-fit items-center gap-1.5 rounded-[14px] border border-[#E5E5EA] bg-[#F5F5F7] px-4 py-3"
                  >
                    {[0, 1, 2].map((dot) => (
                      <motion.span
                        key={dot}
                        animate={reduced ? undefined : { opacity: [0.35, 1, 0.35], y: [0, -2.5, 0] }}
                        transition={{ duration: 0.75, repeat: Infinity, delay: dot * 0.15 }}
                        className="h-1.5 w-1.5 rounded-full bg-[#6E6E73]"
                      />
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
              <div ref={bottom} />
            </div>

            {/* Composer Bawah */}
            <form
              onSubmit={handleFormSubmit}
              className="flex items-end gap-2.5 border-t border-[#E5E5EA] bg-[#FFFFFF] p-4"
            >
              <div className="flex-1">
                <label htmlFor="simulator-chat-input" className="sr-only">
                  Tulis pesan simulasi Telegram
                </label>
                <input
                  id="simulator-chat-input"
                  type="text"
                  maxLength={1000}
                  value={inputText}
                  disabled={!!viewingArchive || !sheetsSource.agentConfigured}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Tanya layanan, harga, atau ketersediaan di Google Sheet..."
                  className="min-h-[44px] w-full rounded-[10px] border border-[#8E8E93] bg-[#FFFFFF] px-3.5 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] hover:border-[#1D1D1F]"
                />
              </div>
              <button
                type="submit" disabled={busy || realHistoryLoading || !!viewingArchive || !sheetsSource.agentConfigured}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[10px] bg-[#1D1D1F] px-5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#3A3A3C] transition-colors"
              >
                {busy ? "Menunggu AI…" : "Kirim"}
              </button>
            </form>
          </Card>

          {/* Kolom Kanan: 2 Kartu Vertikal */}
          <div
            className={cn(
              "flex flex-col gap-5",
              mobileTab !== "inspector" && "hidden lg:flex"
            )}
          >
            {/* Kartu 1: Log Aksi AI Agent */}
            <Card>
              <CardHeader className="flex-row items-center justify-between gap-2">
                <div>
                  <CardTitle>Log Aksi AI Agent</CardTitle>
                  <CardDescription>
                    Jejak aksi baca Google Sheet pada sesi ini.
                  </CardDescription>
                </div>
                <span className="font-mono text-xs font-semibold text-[#6E6E73]">
                  {traces.length} aksi
                </span>
              </CardHeader>
              <CardContent>
                {traces.length === 0 ? (
                  <p className="rounded-[10px] border border-[#E5E5EA] bg-[#F5F5F7] px-3.5 py-5 text-center text-xs text-[#6E6E73]">
                    Kirim pertanyaan untuk melihat aksi baca Google Sheet.
                  </p>
                ) : (
                  <ul className="flex flex-col gap-2.5">
                    {traces.map((trace) => {
                      const isExpanded = expandedTraceId === trace.id;
                      return (
                        <li
                          key={trace.id}
                          className="overflow-hidden rounded-[10px] border border-[#E5E5EA] bg-[#FFFFFF]"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedTraceId(isExpanded ? null : trace.id)
                            }
                            aria-expanded={isExpanded}
                            className="flex min-h-[44px] w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-[#F5F5F7] transition-colors"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-mono text-xs font-semibold text-[#1D1D1F]">
                                {trace.toolName} -&gt; {trace.target}
                              </p>
                              <p className="text-[11px] text-[#6E6E73]">
                                {trace.timestampWib}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <CheckCircle
                                size={15}
                                weight="fill"
                                aria-hidden="true"
                                className="text-[#1B7A32]"
                              />
                              <CaretDown
                                size={14}
                                weight="bold"
                                aria-hidden="true"
                                className={cn(
                                  "text-[#6E6E73] transition-transform",
                                  isExpanded && "rotate-180"
                                )}
                              />
                            </div>
                          </button>

                          {isExpanded && (
                            <pre className="overflow-x-auto border-t border-[#E5E5EA] bg-[#F5F5F7] p-3 font-mono text-[11px] leading-relaxed text-[#1D1D1F]">
                              {JSON.stringify(trace.payload, null, 2)}
                            </pre>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card><CardHeader><CardTitle>Google Sheet asli</CardTitle>
              <CardDescription>Sumber jawaban AI Agent yang telah Anda hubungkan.</CardDescription>
              </CardHeader><CardContent className="space-y-3 text-sm">
                <p className="rounded-lg border border-[#C7DFFF] bg-[#E8F2FF] p-3">{sheetsSource.file?.title}</p>
                <p className="text-[#6E6E73]">AI membaca data terbaru saat Anda mengirim pertanyaan.</p>
                <p className="text-[#6E6E73]">Percakapan disimpan terenkripsi di MySQL dan dimuat kembali saat halaman dibuka.</p>
              </CardContent></Card>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
