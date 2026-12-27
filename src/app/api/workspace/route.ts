import { currentOwner, origin } from "@/lib/server/session";
import { db } from "@/lib/server/db";
import { getCategoryPreset } from "@/lib/category-presets";

const categories = [
  "Rental PlayStation", "Rental Konsol PlayStation", "Sewa Lapangan & Ruang",
  "Barbershop & Salon", "Sewa Kamera & Alat", "Usaha Jasa Lainnya",
];
const zones = ["WIB (UTC+7)", "WITA (UTC+8)", "WIT (UTC+9)"];

async function save(request: Request) {
  const fail = (error: string, status: number) => Response.json({ error }, { status });
  if (request.headers.get("origin") !== origin) return fail("Asal permintaan tidak sesuai.", 403);
  const owner = await currentOwner();
  if (!owner) return fail("Sesi berakhir. Silakan masuk kembali.", 401);
  const input = await request.json().catch(() => null);
  const custom = input?.category === "Usaha Jasa Lainnya";
  if (typeof input?.name !== "string" || input.name.trim().length < 2 || input.name.length > 150 ||
      !categories.includes(input.category) || !zones.includes(input.timezone) ||
      typeof input.description !== "string" || input.description.length > 4000 ||
      (custom && (typeof input.customBusinessType !== "string" ||
        input.customBusinessType.trim().length < 2 || input.customBusinessType.length > 150 ||
        !["jam", "hari", "sesi"].includes(input.bookingUnit)))) {
    return fail("Periksa nama, kategori, zona waktu, dan deskripsi usaha.", 400);
  }
  const data = {
    nama: input.name.trim(), kategori: input.category, timezone: input.timezone,
    kategoriKhusus: custom ? input.customBusinessType.trim() : null,
    deskripsi: input.description.trim() || null,
    satuan: getCategoryPreset(input.category, input.customBusinessType, input.bookingUnit).unitLabel,
  };
  const ownerUserId = owner.user.id;
  if (request.method === "PATCH") {
    if (!owner.workspace || input.id !== owner.workspace.id.toString()) return fail("Usaha tidak ditemukan.", 404);
    const result = await db().workspace.updateMany({
      where: { ownerUserId, id: owner.workspace.id, status: "active" }, data,
    });
    if (!result.count) return fail("Profil tidak dapat diperbarui.", 409);
    return Response.json({ id: input.id });
  }
  // Serialisasikan pengiriman onboarding bersamaan dari dua tab pemilik.
  const workspace = await db().$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${ownerUserId} FOR UPDATE`;
    const existing = await tx.workspace.findFirst({ where: { ownerUserId, status: "active" }, select: { id: true } });
    return existing ?? tx.workspace.create({
      data: { ...data, ownerUserId, mataUang: "IDR", status: "active" }, select: { id: true },
    });
  });
  return Response.json({ id: workspace.id.toString() });
}

export { save as POST, save as PATCH };
