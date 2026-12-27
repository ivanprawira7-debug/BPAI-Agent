import { Suspense } from "react";
import { redirect } from "next/navigation";
import { requireOwner } from "@/lib/server/session";

async function NewOwner({ children }: { children: React.ReactNode }) {
  const { workspace } = await requireOwner();
  if (workspace) redirect("/dashboard");
  return children;
}

export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={null}><NewOwner>{children}</NewOwner></Suspense>;
}
