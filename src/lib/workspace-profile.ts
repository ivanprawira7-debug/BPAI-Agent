import type { BusinessProfile } from "@/lib/mock-data";

export async function saveWorkspace(profile: Partial<BusinessProfile>) {
  const response = await fetch("/api/workspace", {
    method: profile.id ? "PATCH" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(profile),
  });
  if (response.status === 401) {
    window.location.replace(new URL("/login", window.location.origin).href);
    throw new Error("Sesi berakhir.");
  }
  const result = await response.json();
  if (!response.ok || !result.id) throw new Error(result.error || "Profil gagal disimpan.");
  return String(result.id);
}
