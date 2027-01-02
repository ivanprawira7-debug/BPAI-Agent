"use client";

import { ArrowSquareOut } from "@phosphor-icons/react";
import { Badge } from "@/components/ui/Badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";

interface TelegramSidebarInfoProps {
  hasBot: boolean;
  webhookActive: boolean;
  ownerLinked: boolean;
}

export function TelegramSidebarInfo({
  hasBot,
  webhookActive,
  ownerLinked,
}: TelegramSidebarInfoProps) {
  return (
    <div className="flex flex-col gap-5">
      <Card>
        <CardHeader>
          <CardTitle>Ringkasan Status</CardTitle>
          <CardDescription>
            Status koneksi bot, webhook, dan akses admin saat ini.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col divide-y divide-[#E5E5EA]">
          <div className="flex items-center justify-between gap-2 pb-3">
            <span className="text-sm font-medium text-[#1D1D1F]">
              Token BotFather
            </span>
            {hasBot ? (
              <Badge variant="success">Terhubung</Badge>
            ) : (
              <Badge variant="neutral">Belum</Badge>
            )}
          </div>
          <div className="flex items-center justify-between gap-2 py-3">
            <span className="text-sm font-medium text-[#1D1D1F]">
              Layanan Pelanggan
            </span>
            {webhookActive ? (
              <Badge variant="success">Aktif</Badge>
            ) : (
              <Badge variant="warning">Nonaktif</Badge>
            )}
          </div>
          <div className="flex items-center justify-between gap-2 pt-3">
            <span className="text-sm font-medium text-[#1D1D1F]">
              Akses Owner (/admin)
            </span>
            {ownerLinked ? (
              <Badge variant="success">Tertaut</Badge>
            ) : (
              <Badge variant="neutral">Belum</Badge>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Cara Ambil Token @BotFather</CardTitle>
          <CardDescription>
            Tiga langkah singkat membuat bot Telegram resmi untuk usaha Anda.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ol className="flex flex-col gap-3 text-sm">
            <li className="flex items-start gap-2.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E8F2FF] font-mono text-xs font-semibold text-[#0066D6]">
                1
              </span>
              <span className="leading-relaxed text-[#6E6E73]">
                Buka Telegram dan cari akun resmi{" "}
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
                , lalu masukkan nama tampilan dan username berakhiran{" "}
                <span className="font-mono text-[#1D1D1F]">bot</span>.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E8F2FF] font-mono text-xs font-semibold text-[#0066D6]">
                3
              </span>
              <span className="leading-relaxed text-[#6E6E73]">
                Salin API Token yang diberikan, tempelkan pada form di samping, lalu klik{" "}
                <span className="font-semibold text-[#1D1D1F]">
                  Verifikasi dan Hubungkan
                </span>
                .
              </span>
            </li>
          </ol>

          <a
            href="https://t.me/BotFather"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[10px] border border-[#8E8E93] bg-[#FFFFFF] px-4 text-sm font-semibold text-[#1D1D1F] transition-colors hover:bg-[#F5F5F7]"
          >
            <span>Buka @BotFather</span>
            <ArrowSquareOut size={15} weight="bold" aria-hidden="true" />
          </a>
        </CardContent>
      </Card>
    </div>
  );
}