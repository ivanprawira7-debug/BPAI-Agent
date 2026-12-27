"use client";

import { useEffect, useState } from "react";
import { ArrowsClockwise, ArrowSquareOut, Table } from "@phosphor-icons/react";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { requestSheets, sheetsMessage } from "@/lib/sheets-client";
import type { SpreadsheetPreview } from "@/lib/sheets";

function columnLabel(index: number) {
  let label = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    label = String.fromCharCode(65 + ((n - 1) % 26)) + label;
  }
  return label;
}

export function SheetPreview({ initial, fileId }: { initial?: SpreadsheetPreview; fileId: string }) {
  const [preview, setPreview] = useState(initial);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(!initial);

  useEffect(() => {
    if (initial && !refresh) return;
    let active = true;
    requestSheets<SpreadsheetPreview>("GET").then(data => {
      if (!active) return;
      if (data.id !== fileId) {
        setError("Pilihan file telah berubah. Muat ulang halaman untuk melihat file aktif.");
        return;
      }
      setPreview(data);
    }).catch(error => {
      if (active) setError(sheetsMessage(error));
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fileId, refresh, initial]);

  const total = preview?.tabs.reduce((sum, tab) => sum + tab.headers.filter(Boolean).length, 0);
  return (
    <Card>
      <CardHeader className="flex flex-wrap items-start justify-between gap-3 sm:flex-row">
        <div className="min-w-0 flex-1">
          <CardTitle>Struktur spreadsheet</CardTitle>
          <CardDescription>
            {preview ? preview.tabs.length + " tab · " + total + " header · " + preview.timezone : "Membaca baris pertama setiap tab…"}
          </CardDescription>
        </div>
        <Button variant="secondary" loading={loading} leftIcon={<ArrowsClockwise size={17} />}
          onClick={() => { setLoading(true); setError(""); setRefresh(n => n + 1); }}>
          Baca ulang
        </Button>
      </CardHeader>
      <CardContent>
        {error && <p role="alert" className="mb-3 rounded-xl bg-[#FFF1F0] p-3 text-sm text-[#B42318]">
          {error} {preview && "Pratinjau berikut adalah hasil sebelumnya."}
        </p>}
        {preview && <>
          <div className="divide-y divide-[#E5E5EA] rounded-xl border border-[#E5E5EA]">
            {preview.tabs.map(tab => (
              <section key={tab.gid} className="px-4 py-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex min-w-0 items-center gap-2 text-sm font-semibold">
                    <Table className="shrink-0 text-[#007AFF]" size={18} />
                    <span className="break-all">{tab.title}</span>
                  </h3>
                  <a href={"https://docs.google.com/spreadsheets/d/" + fileId + "/edit#gid=" + tab.gid}
                    target="_blank" rel="noopener noreferrer" aria-label={"Buka tab " + tab.title + " di Google Sheets"}
                    className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg text-[#0066D6] hover:bg-[#EAF3FF]">
                    <ArrowSquareOut size={18} />
                  </a>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {tab.headers.length ? tab.headers.map((header, index) => (
                    <span key={index} className="max-w-full break-all rounded-lg bg-[#F5F5F7] px-2.5 py-1.5 text-xs">
                      <span className="mr-2 font-mono text-[#0066D6]">{columnLabel(index)}</span>
                      {header || "(kosong)"}
                    </span>
                  )) : <span className="text-sm text-[#6E6E73]">Baris pertama kosong atau tab tidak memiliki kolom.</span>}
                </div>
              </section>
            ))}
          </div>
          <p className="mt-4 text-xs leading-relaxed text-[#6E6E73]">
            Pratinjau ini menampilkan baris pertama. Saat analisis dijalankan, AI dapat mencari header hingga baris kelima. Penulisan booking belum aktif.
          </p>
        </>}
      </CardContent>
    </Card>
  );
}
