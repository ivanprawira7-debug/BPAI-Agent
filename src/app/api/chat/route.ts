import { currentOwner } from "@/lib/server/session";

export async function POST(request: Request) {
  const fail = (error: string, status: number) => Response.json({ error }, { status });
  const owner = await currentOwner();
  if (!owner) return fail("Sesi berakhir. Silakan masuk kembali.", 401);
  if (!owner.workspace) return fail("Lengkapi profil usaha terlebih dahulu.", 403);
  const key = process.env.INTERNAL_SERVICE_KEY;
  if (!key) return fail("Kunci internal belum diatur. Jalankan npm run dev.", 503);
  const body = await request.json().catch(() => null);
  if (typeof body?.prompt !== "string" || !body.prompt.trim() || body.prompt.length > 2000 ||
      !Array.isArray(body.history) || !Array.isArray(body.demo?.units) ||
      !Array.isArray(body.demo.bookings) || typeof body.instructions !== "string") {
    return fail("Periksa pesan dan data simulasi.", 400);
  }
  const url = process.env.AI_SERVICE_URL || "http://127.0.0.1:8001";
  try {
    const response = await fetch(url + "/ai/v1/chat/turn", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
      headers: { "Content-Type": "application/json", "X-Internal-Service-Key": key },
      body: JSON.stringify({
        business_id: owner.workspace.id.toString(),
        conversation_id: crypto.randomUUID(),
        user_message: body.prompt,
        history: body.history.slice(-30),
        agent: {
          agent_id: "simulator", agent_version: 1,
          compiled_system_prompt: body.instructions,
          current_local_datetime_iso: body.localTime,
        },
        demo: body.demo,
      }),
    });
    if (response.status === 401) return fail("Kunci internal Next.js dan Python berbeda.", 502);
    if (response.status === 422) return fail("Format data demo ditolak Python.", 422);
    if (!response.ok) return fail("Periksa layanan Python dan LLM_PROVIDER=mock.", 502);
    const turn = await response.json();
    if (!turn.reply_text || !Array.isArray(turn.executed_actions)) {
      return fail("Respons Python tidak sesuai format simulator.", 502);
    }
    return Response.json({ reply: turn.reply_text, action: turn.executed_actions[0] });
  } catch {
    return fail("Layanan Python tidak merespons. Periksa terminal dev:ai.", 503);
  }
}
