"use client";

import Link from "next/link";
import { Robot } from "@phosphor-icons/react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { EmptyState } from "@/components/ui/EmptyState";
import { RealAgentSetup } from "@/components/agents/RealAgentSetup";
import { useWorkspace } from "@/context/WorkspaceContext";

export default function AgentConfigPage() {
  const { sheetsSource } = useWorkspace();
  if (sheetsSource.file) return <RealAgentSetup />;

  return <DashboardShell title="AI Agent">
    <div className="mx-auto max-w-3xl py-6">
      <EmptyState
        icon={<Robot size={28} weight="regular" />}
        title="Belum ada Google Sheets yang terhubung"
        description="Hubungkan dan analisis spreadsheet operasional Anda terlebih dahulu untuk mengatur AI Agent sesuai data usaha."
        action={<Link href="/integrations/sheets"
          className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] bg-[#0066D6] px-4 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#0052AD] transition-colors">
          Hubungkan Google Sheets
        </Link>}
      />
    </div>
  </DashboardShell>;
}
