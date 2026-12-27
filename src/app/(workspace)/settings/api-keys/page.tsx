"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  Copy,
  Key,
  LockSimple,
  Plus,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Input";
import { useWorkspace } from "@/context/WorkspaceContext";
import { generateApiKey } from "@/lib/api";
import { type ApiKeyRecord } from "@/lib/mock-data";

const SCOPE_OPTIONS = [
  { value: "webhook_telegram", label: "Webhook & Integrasi Bot" },
  { value: "sheets_sync", label: "Sinkronisasi Google Sheets" },
  { value: "full_access", label: "Akses Penuh Workspace" },
];

const HEADER_EXAMPLE = `POST /api/agents/rn_01/test
Authorization: Bearer biz_live_••••
Content-Type: application/json`;

export default function ApiKeysPage() {
  const { apiKeys, addApiKey, revokeApiKey } = useWorkspace();

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newKeyName, setNewKeyName] = useState("");
  const [newKeyScope, setNewKeyScope] = useState<ApiKeyRecord["scope"]>("webhook_telegram");
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [creating, setCreating] = useState(false);

  const [revealedKey, setRevealedKey] = useState<{
    name: string;
    plainKey: string;
  } | null>(null);
  const [copiedReveal, setCopiedReveal] = useState(false);
  const [copiedHeader, setCopiedHeader] = useState(false);

  const [revokeTarget, setRevokeTarget] = useState<ApiKeyRecord | null>(null);

  const activeKeysCount = apiKeys.filter((k) => k.status === "active").length;

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setCreateModalOpen(false);
        setRevokeTarget(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  async function handleCreateKey(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (newKeyName.trim().length < 2) {
      setNameError("Masukkan nama kunci minimal 2 karakter.");
      return;
    }

    setNameError(undefined);
    setCreating(true);
    try {
      const { record, plainKey } = await generateApiKey(
        newKeyName.trim(),
        newKeyScope
      );
      addApiKey(record);
      setRevealedKey({ name: record.name, plainKey });
      setCreateModalOpen(false);
      setNewKeyName("");
      setNewKeyScope("webhook_telegram");
    } finally {
      setCreating(false);
    }
  }

  async function handleCopyText(text: string, type: "reveal" | "header") {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Tetap tampilkan umpan balik tersalin
    }
    if (type === "reveal") {
      setCopiedReveal(true);
      window.setTimeout(() => setCopiedReveal(false), 2500);
    } else {
      setCopiedHeader(true);
      window.setTimeout(() => setCopiedHeader(false), 2500);
    }
  }

  function confirmRevoke() {
    if (!revokeTarget) return;
    revokeApiKey(revokeTarget.id);
    setRevokeTarget(null);
  }

  return (
    <DashboardShell title="API Keys">
      <div className="mx-auto flex max-w-6xl flex-col gap-5">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-xl font-bold tracking-tight text-[#1D1D1F]">
              API Keys
            </h2>
            <Badge variant="neutral">{activeKeysCount} kunci aktif</Badge>
          </div>
          <Button
            variant="primary"
            leftIcon={<Plus size={16} weight="bold" />}
            onClick={() => {
              setNameError(undefined);
              setCreateModalOpen(true);
            }}
          >
            Buat API Key Baru
          </Button>
        </div>

        {/* Kartu One-Time Reveal (Tampil Kondisional setelah membuat kunci baru) */}
        {revealedKey && (
          <Card className="border-[#007AFF]">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <WarningCircle
                  size={20}
                  weight="fill"
                  aria-hidden="true"
                  className="mt-0.5 shrink-0 text-[#B25000]"
                />
                <div>
                  <p className="text-sm font-semibold text-[#1D1D1F]">
                    Kunci baru dibuat: {revealedKey.name}
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-[#B25000]">
                    Salin kunci ini sekarang. Demi keamanan, token penuh hanya ditampilkan satu kali.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRevealedKey(null)}
                aria-label="Tutup tampilan token penuh"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] text-[#6E6E73] hover:bg-[#F5F5F7] hover:text-[#1D1D1F]"
              >
                <X size={18} weight="bold" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1 rounded-[10px] border border-[#E5E5EA] bg-[#F5F5F7] px-3.5 py-3">
                <p className="break-all font-mono text-xs font-semibold text-[#1D1D1F]">
                  {revealedKey.plainKey}
                </p>
              </div>
              <Button
                variant="primary"
                onClick={() => handleCopyText(revealedKey.plainKey, "reveal")}
                leftIcon={
                  copiedReveal ? (
                    <Check size={16} weight="bold" />
                  ) : (
                    <Copy size={16} weight="regular" />
                  )
                }
              >
                {copiedReveal ? "Tersalin" : "Salin Kunci"}
              </Button>
            </div>
          </Card>
        )}

        {/* Layout 2 Kolom (Kiri 66% / Kanan 34%) */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,66fr)_minmax(0,34fr)] lg:items-start">
          {/* Kolom Kiri: Daftar API Keys */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Key size={18} weight="regular" aria-hidden="true" className="text-[#007AFF]" />
                <CardTitle>Daftar API Keys</CardTitle>
              </div>
              <CardDescription>
                Gunakan kunci ini untuk menghubungkan aplikasi lain (seperti website atau kasir POS) ke bot BPAI Agent milikmu. API key model AI dikelola langsung oleh platform.
              </CardDescription>
            </CardHeader>

            <CardContent>
              <div className="overflow-x-auto -mx-5 px-5">
                <table className="w-full min-w-[560px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E5E5EA] text-xs font-semibold text-[#6E6E73]">
                      <th className="pb-2.5 pr-4">Nama Kunci</th>
                      <th className="pb-2.5 pr-4">Token</th>
                      <th className="pb-2.5 pr-4">Dibuat</th>
                      <th className="pb-2.5 pr-4">Status</th>
                      <th className="pb-2.5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E5EA]">
                    {apiKeys.map((item) => (
                      <tr key={item.id}>
                        <td className="py-3.5 pr-4 font-medium text-[#1D1D1F]">
                          {item.name}
                        </td>
                        <td className="py-3.5 pr-4 font-mono text-xs text-[#6E6E73]">
                          {item.maskedKey}
                        </td>
                        <td className="py-3.5 pr-4 text-xs text-[#6E6E73]">
                          {item.createdAt}
                        </td>
                        <td className="py-3.5 pr-4">
                          {item.status === "active" ? (
                            <Badge variant="success">Aktif</Badge>
                          ) : (
                            <Badge variant="neutral">Dicabut</Badge>
                          )}
                        </td>
                        <td className="py-3.5 text-right">
                          {item.status === "active" ? (
                            <button
                              type="button"
                              onClick={() => setRevokeTarget(item)}
                              className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] px-3 text-xs font-semibold text-[#C81E1E] hover:bg-[#FCECEC] transition-colors"
                            >
                              Cabut
                            </button>
                          ) : (
                            <span className="text-xs text-[#6E6E73]">-</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Kolom Kanan (34%): Cara Pakai & Keamanan */}
          <div className="flex flex-col gap-5">
            <Card>
              <CardHeader>
                <CardTitle>Cara Pakai di Header</CardTitle>
                <CardDescription>
                  Sertakan kunci pada header Authorization saat memanggil endpoint bot.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <pre className="overflow-x-auto rounded-[12px] bg-[#1D1D1F] p-4 font-mono text-xs leading-relaxed text-[#FFFFFF]">
                  {HEADER_EXAMPLE}
                </pre>
                <Button
                  variant="secondary"
                  fullWidth
                  onClick={() => handleCopyText(HEADER_EXAMPLE, "header")}
                  leftIcon={
                    copiedHeader ? (
                      <Check size={16} weight="bold" className="text-[#1B7A32]" />
                    ) : (
                      <Copy size={16} weight="regular" />
                    )
                  }
                >
                  {copiedHeader ? "Tersalin" : "Salin Contoh Header"}
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <LockSimple size={18} weight="regular" aria-hidden="true" className="text-[#007AFF]" />
                  <CardTitle>Keamanan Kunci</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <ul className="flex flex-col gap-2.5 text-xs leading-relaxed text-[#6E6E73]">
                  <li>
                    1. Simpan token <span className="font-mono text-[#1D1D1F]">biz_live_...</span> di environment server, jangan di kode browser publik.
                  </li>
                  <li>
                    2. Pisahkan kunci untuk tiap integrasi (misal kasir POS dan website) agar mudah diaudit.
                  </li>
                  <li>
                    3. Segera cabut kunci lama jika perangkat atau integrasi tidak lagi digunakan.
                  </li>
                </ul>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      {/* Modal Buat API Key Baru */}
      {createModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1D1D1F]/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-create-key-title"
          onClick={() => setCreateModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-[16px] border border-[#E5E5EA] bg-[#FFFFFF] p-6 shadow-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3
                id="modal-create-key-title"
                className="text-lg font-bold text-[#1D1D1F]"
              >
                Buat API Key Baru
              </h3>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                aria-label="Tutup modal"
                className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-[#6E6E73] hover:bg-[#F5F5F7]"
              >
                <X size={18} weight="bold" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreateKey} noValidate className="mt-4 flex flex-col gap-4">
              <Input
                id="new-api-key-name"
                label="Nama Kunci"
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                placeholder="Contoh: Integrasi Kasir POS"
                error={nameError}
                required
              />

              <Select
                id="new-api-key-scope"
                label="Cakupan Akses"
                value={newKeyScope}
                onChange={(e) =>
                  setNewKeyScope(e.target.value as ApiKeyRecord["scope"])
                }
                options={SCOPE_OPTIONS}
              />

              <div className="mt-2 flex items-center justify-end gap-2.5">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setCreateModalOpen(false)}
                >
                  Batal
                </Button>
                <Button type="submit" variant="primary" loading={creating}>
                  Buat Kunci
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Cabut API Key */}
      {revokeTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1D1D1F]/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-revoke-key-title"
          onClick={() => setRevokeTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-[16px] border border-[#E5E5EA] bg-[#FFFFFF] p-6 shadow-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <h3
              id="modal-revoke-key-title"
              className="text-lg font-bold text-[#1D1D1F]"
            >
              Cabut API Key?
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#6E6E73]">
              Kunci <span className="font-semibold text-[#1D1D1F]">{revokeTarget.name}</span>{" "}
              (<span className="font-mono text-xs">{revokeTarget.prefix}...</span>) akan segera berhenti berfungsi untuk semua permintaan API.
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setRevokeTarget(null)}
              >
                Batal
              </Button>
              <Button type="button" variant="danger" onClick={confirmRevoke}>
                Ya, Cabut Kunci
              </Button>
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}