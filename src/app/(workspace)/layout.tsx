import { Suspense } from "react";
import { redirect } from "next/navigation";
import { requireOwner } from "@/lib/server/session";
import { WorkspaceProvider } from "@/context/WorkspaceContext";

async function OwnerArea({ children }: { children: React.ReactNode }) {
  const { user, workspace } = await requireOwner();
  if (!workspace) redirect("/onboarding/business");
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
  return <WorkspaceProvider key={profile.id} profile={profile}>{children}</WorkspaceProvider>;
}

export default function ProtectedLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<p role="status" className="p-6 text-sm">Memeriksa sesi…</p>}>
    <OwnerArea>{children}</OwnerArea>
  </Suspense>;
}
