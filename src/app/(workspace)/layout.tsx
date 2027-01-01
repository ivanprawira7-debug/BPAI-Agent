import { Suspense } from "react";
import { redirect } from "next/navigation";
import { io } from "next/cache";
import { savedSource } from "@/lib/server/sheets-account";
import { requireOwner } from "@/lib/server/session";
import { WorkspaceProvider } from "@/context/WorkspaceContext";

async function OwnerArea({ children }: { children: React.ReactNode }) {
  await io();
  const { user, workspace, googleSubject } = await requireOwner();
  if (!workspace) redirect("/onboarding/business");
  const source = googleSubject ? await savedSource({
    workspaceId: workspace.id, connectedById: user.id, googleSubject, email: user.email,
  }) : { email: user.email, connected: false, file: null, schemaApproved: false,
    agentConfigured: false, telegramConnected: false, telegramActive: false };
  const profile = {
    id: workspace.id.toString(),
    name: workspace.nama,
    category: workspace.kategori,
    customBusinessType: workspace.kategoriKhusus ?? undefined,
    description: workspace.deskripsi ?? "",
    timezone: workspace.timezone,
    bookingUnit: workspace.satuan,
    city: workspace.kota ?? "",
    contactPhone: workspace.telepon ?? "",
    ownerName: user.nama,
    ownerEmail: user.email,
  };
  return <WorkspaceProvider key={profile.id} profile={profile} sheetsSource={source}>{children}</WorkspaceProvider>;
}

export default function ProtectedLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<p role="status" className="p-6 text-sm">Memeriksa sesi…</p>}>
    <OwnerArea>{children}</OwnerArea>
  </Suspense>;
}
