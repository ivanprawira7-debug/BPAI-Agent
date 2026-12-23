"use client";

import React, { useRef, useState } from "react";
import {
  ArrowCounterClockwise,
  ArrowsClockwise,
  CaretDown,
  CheckCircle,
  PaperPlaneTilt,
  Table,
} from "@phosphor-icons/react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { useWorkspace } from "@/context/WorkspaceContext";
import { type SheetDefinition } from "@/lib/mock-data";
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

const INITIAL_MESSAGES: SimChatMessage[] = [
  {
    id: "sim_welcome",
    role: "assistant",
    content:
      "Halo! Selamat datang di Rental PS Nusantara. Silakan pilih skenario cepat di atas atau ketik pesan untuk menguji alur cek unit, booking, dan pembatalan via Telegram.",
    timestamp: "Sekarang",
  },
];

function nowWib(): string {
  const t = new Date().toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return `${t.replace(".", ":")} WIB`;
}

export default function SimulatorPage() {
  const {
    agentConfig,
    activePreset,
    businessProfile,
    units,
    sheets,
    addSimulatedBooking,
    cancelBooking,
    appendActivityLog,
  } = useWorkspace();

  const [mobileTab, setMobileTab] = useState<"chat" | "inspector">("chat");
  const [messages, setMessages] = useState<SimChatMessage[]>(INITIAL_MESSAGES);
  const [traces, setTraces] = useState<TraceEntry[]>([]);
  const [expandedTraceId, setExpandedTraceId] = useState<string | null>(null);
  const [activeSheetTab, setActiveSheetTab] = useState<SheetDefinition["name"]>(activePreset.bookingSheetName);
  const [highlightedBookingIds, setHighlightedBookingIds] = useState<string[]>([]);
  const [inputText, setInputText] = useState("");
  const idCounterRef = useRef(1);

  const enabledToolsCount = agentConfig.tools.filter((t) => t.enabled).length || 3;

  function processUserPrompt(promptText: string) {
    const trimmed = promptText.trim();
    if (!trimmed) return;

    const timeLabel = nowWib();
    const seq = idCounterRef.current;
    idCounterRef.current += 3;
    const userMsg: SimChatMessage = {
      id: `u_${seq}`,
      role: "user",
      content: trimmed,
      timestamp: timeLabel,
    };

    const lower = trimmed.toLowerCase();
    const availablePs5 = units.filter(
      (u) => u.status === "Tersedia" && u.tipe_ps.startsWith("PS5")
    );
    const availableAny = units.filter((u) => u.status === "Tersedia");

    let botMsg: SimChatMessage;
    let newTrace: TraceEntry;

    if (lower.includes("batal") || lower.includes(activePreset.defaultCancelId.toLowerCase())) {
      const targetId = activePreset.defaultCancelId;
      const ok = cancelBooking(targetId);

      newTrace = {
        id: `tr_${seq + 1}`,
        toolName: "cancel_booking",
        target: activePreset.bookingSheetName,
        timestampWib: timeLabel,
        payload: {
          tool: "cancel_booking",
          sheet: "Penyewaan",
          arguments: { sewa_id: targetId },
          result: {
            updated: ok,
            status_baru: ok ? "Dibatalkan" : "Tidak ditemukan",
          },
        },
      };

      botMsg = {
        id: `a_${seq + 2}`,
        role: "assistant",
        traceLabel: `cancel_booking -> ${activePreset.bookingSheetName} (${targetId})`,
        timestamp: timeLabel,
        content: ok
          ? `Booking dengan kode ${targetId} sudah dibatalkan dan statusnya diperbarui menjadi Dibatalkan di tab Penyewaan. Unit terkait kembali tersedia untuk jadwal lain.`
          : `Kode booking ${targetId} tidak ditemukan di tab Penyewaan. Mohon periksa kembali nomor sewa Anda.`,
      };

      setActiveSheetTab(activePreset.bookingSheetName);
    } else if (
      lower.includes("booking") ||
      lower.includes("pesan") ||
      lower.includes("sewa")
    ) {
      const chosenUnit = availablePs5[0] ?? availableAny[0] ?? units[0];
      const durasi = lower.includes("3 jam") ? 3 : 2;
      const created = addSimulatedBooking({
        nama_pelanggan: "Fajar Nugroho",
        nomor_hp: "0812-9044-1182",
        telegram: "@fajarnugroho",
        unit_id: chosenUnit.unit_id,
        tanggal_sewa: "2026-12-24",
        jam_mulai: "19:00",
        durasi_jam: durasi,
      });

      setHighlightedBookingIds((prev) => [created.sewa_id, ...prev]);
      setActiveSheetTab(activePreset.bookingSheetName);

      newTrace = {
        id: `tr_${seq + 1}`,
        toolName: "create_booking",
        target: `${activePreset.customerSheetName}, ${activePreset.bookingSheetName}`,
        timestampWib: timeLabel,
        payload: {
          tool: "create_booking",
          sheets: ["Pelanggan", "Penyewaan"],
          arguments: {
            nama_pelanggan: created.nama_pelanggan,
            nomor_hp: "0812-9044-1182",
            unit_id: created.unit_id,
            jam_mulai: created.jam_mulai,
            durasi_jam: created.durasi_jam,
          },
          result: {
            sewa_id: created.sewa_id,
            total_biaya: created.total_biaya,
            status: created.status,
          },
        },
      };

      botMsg = {
        id: `a_${seq + 2}`,
        role: "assistant",
        traceLabel: `create_booking -> ${activePreset.customerSheetName}, ${activePreset.bookingSheetName} (${created.sewa_id})`,
        timestamp: timeLabel,
        content: `Booking berhasil dicatat dengan kode ${created.sewa_id} untuk unit ${created.unit_id} selama ${created.durasi_jam} ${activePreset.unitLabel} mulai pukul ${created.jam_mulai} WIB (total Rp${created.total_biaya.toLocaleString("id-ID")}). Konfirmasi juga dicatat atas nama ${created.nama_pelanggan} (nomor HP 0812-9044-1182).`,
      };
    } else {
      appendActivityLog({
        action: "check_availability",
        target: activePreset.resourceSheetName,
        status: "Berhasil",
      });

      const listUnits = availablePs5.length > 0 ? availablePs5 : availableAny;
      const unitCodes = listUnits.map((u) => u.unit_id).join(", ");

      newTrace = {
        id: `tr_${seq + 1}`,
        toolName: "check_availability",
        target: activePreset.resourceSheetName,
        timestampWib: timeLabel,
        payload: {
          tool: "check_availability",
          sheet: "Data_PS",
          arguments: {
            tipe_ps: "PS5",
            jam_mulai: "19:00",
          },
          result: {
            tersedia: listUnits.length,
            unit_ids: listUnits.map((u) => u.unit_id),
            tarif_per_jam: listUnits[0]?.tarif ?? 15000,
          },
        },
      };

      botMsg = {
        id: `a_${seq + 2}`,
        role: "assistant",
        traceLabel: `check_availability -> ${activePreset.resourceSheetName} (${listUnits.length} ${activePreset.resourceMetricUnit})`,
        timestamp: timeLabel,
        content:
          listUnits.length > 0
            ? `Untuk pukul 19:00 WIB tersedia ${listUnits.length} unit siap pakai (${unitCodes}) dengan tarif Rp${listUnits[0].tarif.toLocaleString("id-ID")}/jam. Jika ingin langsung booking, silakan kirim durasi sewa, nama lengkap, dan nomor HP aktif Anda.`
            : "Saat ini seluruh unit sedang terpakai pada jam tersebut. Silakan pilih jam mulai lain dalam jam operasional 09:00 - 23:00 WIB.",
      };

      setActiveSheetTab(activePreset.resourceSheetName);
    }

    setMessages((prev) => [...prev, userMsg, botMsg]);
    setTraces((prev) => [newTrace, ...prev]);
    setExpandedTraceId(newTrace.id);
    setInputText("");
  }

  function handleFormSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    processUserPrompt(inputText);
  }

  function handleResetConversation() {
    setMessages(INITIAL_MESSAGES);
    setTraces([]);
    setExpandedTraceId(null);
    setHighlightedBookingIds([]);
    setInputText("");
  }

  const activeSheet =
    sheets.find((s) => s.name === activeSheetTab) ?? sheets[0];

  const quickScenarios = activePreset.quickScenarios;

  return (
    <DashboardShell title="Simulasi Chat">
      <div className="mx-auto flex max-w-6xl flex-col gap-5">
        {/* Bar Header Simulasi */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-xl font-bold tracking-tight text-[#1D1D1F]">
              Simulasi Chat
            </h2>
            <Badge variant="info">Mode Uji Coba</Badge>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleResetConversation}
            leftIcon={<ArrowCounterClockwise size={16} weight="bold" />}
          >
            Reset Percakapan
          </Button>
        </div>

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
                    {agentConfig.name || "Asisten Rental PS Nusantara"}
                  </p>
                  <p className="truncate text-xs text-[#6E6E73]">
                    Terhubung ke{" "}
                    <span className="font-mono font-medium text-[#1D1D1F]">
                      {businessProfile.spreadsheetTitle}
                    </span>
                  </p>
                </div>
              </div>
              <Badge variant="success">{enabledToolsCount} Tools Aktif</Badge>
            </div>

            {/* Bar Skenario Cepat */}
            <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E5EA] bg-[#F5F5F7] px-5 py-3">
              <span className="text-xs font-semibold text-[#6E6E73]">
                Skenario Cepat:
              </span>
              {quickScenarios.map((scenario) => (
                <button
                  key={scenario}
                  type="button"
                  onClick={() => processUserPrompt(scenario)}
                  className="inline-flex min-h-[44px] items-center rounded-[10px] border border-[#8E8E93] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#1D1D1F] hover:border-[#007AFF] hover:bg-[#E8F2FF] hover:text-[#0066D6] transition-colors"
                >
                  {scenario}
                </button>
              ))}
            </div>

            {/* Area Pesan */}
            <div className="flex min-h-[380px] max-h-[520px] flex-col gap-3.5 overflow-y-auto bg-[#FFFFFF] p-5">
              {messages.map((msg) => (
                <div key={msg.id} className="flex flex-col gap-2">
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
                        "max-w-[88%] rounded-[14px] px-4 py-3 text-sm leading-relaxed",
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
                </div>
              ))}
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
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Tulis pesan uji coba pelanggan (contoh: Cek PS5 jam 19:00)..."
                  className="min-h-[44px] w-full rounded-[10px] border border-[#8E8E93] bg-[#FFFFFF] px-3.5 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] hover:border-[#1D1D1F]"
                />
              </div>
              <button
                type="submit"
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[10px] bg-[#1D1D1F] px-5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#3A3A3C] transition-colors"
              >
                Kirim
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
                    Jejak pemanggilan tool dan payload JSON sesi ini.
                  </CardDescription>
                </div>
                <span className="font-mono text-xs font-semibold text-[#6E6E73]">
                  {traces.length} aksi
                </span>
              </CardHeader>
              <CardContent>
                {traces.length === 0 ? (
                  <p className="rounded-[10px] border border-[#E5E5EA] bg-[#F5F5F7] px-3.5 py-5 text-center text-xs text-[#6E6E73]">
                    Klik salah satu Skenario Cepat atau kirim pesan untuk melihat jejak pemanggilan tool.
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

            {/* Kartu 2: Pratinjau Data Google Sheets */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Table size={18} weight="regular" aria-hidden="true" className="text-[#007AFF]" />
                  <CardTitle>Pratinjau Data Google Sheets</CardTitle>
                </div>
                <CardDescription>
                  Perubahan dari Simulasi Chat langsung tercermin di tabel di bawah ini.
                </CardDescription>
              </CardHeader>

              <CardContent className="flex flex-col gap-3.5">
                {/* Tab Switcher Sheet */}
                <div
                  role="tablist"
                  aria-label="Pilih tab Google Sheets"
                  className="flex flex-wrap gap-1.5 rounded-[10px] border border-[#E5E5EA] bg-[#F5F5F7] p-1"
                >
                  {[activePreset.resourceSheetName, activePreset.customerSheetName, activePreset.bookingSheetName].map((tabName) => {
                    const active = activeSheetTab === tabName;
                    return (
                      <button
                        key={tabName}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveSheetTab(tabName)}
                        className={cn(
                          "min-h-[44px] flex-1 rounded-[8px] px-2.5 font-mono text-xs font-semibold transition-colors",
                          active
                            ? "bg-[#FFFFFF] text-[#0066D6] border border-[#E5E5EA]"
                            : "text-[#6E6E73] hover:text-[#1D1D1F]"
                        )}
                      >
                        {tabName}
                      </button>
                    );
                  })}
                </div>

                {/* Tabel Pratinjau */}
                <div className="overflow-x-auto -mx-5 px-5">
                  <table className="w-full min-w-[360px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E5E5EA] font-mono text-[11px] font-semibold text-[#6E6E73]">
                        {activeSheet.columns.slice(0, 4).map((col) => (
                          <th key={col.key} className="pb-2 pr-3">
                            {col.key}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E5EA]">
                      {activeSheet.rows.slice(0, 6).map((row, idx) => {
                        const rowKey = String(row[activeSheet.primaryKey] ?? idx);
                        const isNew =
                          activeSheet.name === activePreset.bookingSheetName &&
                          highlightedBookingIds.includes(rowKey);

                        return (
                          <tr
                            key={rowKey}
                            className={cn(isNew && "bg-[#E8F2FF]")}
                          >
                            {activeSheet.columns.slice(0, 4).map((col, colIdx) => (
                              <td
                                key={col.key}
                                className="py-2.5 pr-3 font-mono text-[11px] text-[#1D1D1F]"
                              >
                                <span className="inline-flex items-center gap-1.5">
                                  <span>{String(row[col.key] ?? "-")}</span>
                                  {isNew && colIdx === 0 && (
                                    <span className="rounded-[6px] bg-[#0066D6] px-1.5 py-0.5 font-sans text-[10px] font-semibold text-[#FFFFFF]">
                                      Baru
                                    </span>
                                  )}
                                </span>
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <p className="border-t border-[#E5E5EA] pt-3 text-xs leading-relaxed text-[#6E6E73]">
                  Data uji coba di halaman ini tidak mengubah transaksi asli sampai bot dipublikasikan.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}