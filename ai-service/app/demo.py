"""Deterministic demo operations on a browser snapshot. No external I/O."""
import re
from datetime import datetime, timedelta

from pydantic import BaseModel, Field

from app.contracts.chat import ChatTurnRequest, ChatTurnResponse, ExecutedActionLog


class Unit(BaseModel):
    unit_id: str
    tipe_ps: str
    tarif: int = Field(ge=0)
    status: str


class Booking(BaseModel):
    sewa_id: str
    unit_id: str
    status: str


class DemoSnapshot(BaseModel):
    units: list[Unit]
    bookings: list[Booking]
    enabled: list[str]
    prefix: str
    label: str


def simulate(turn: ChatTurnRequest, demo: DemoSnapshot) -> ChatTurnResponse:
    message = (turn.user_message or "").strip().lower()

    def reply(text: str, tool: str = "", **data) -> ChatTurnResponse:
        response = ChatTurnResponse(action="reply", reply_text=text)
        if tool:
            response.executed_actions.append(ExecutedActionLog(
                tool_call_id=turn.conversation_id, tool_name=tool,
                action_summary=text, success=True, dry_run=True, data=data,
            ))
        return response

    if re.search(r"\b(batal|batalkan|cancel)\b", message):
        if "update_status" not in demo.enabled:
            return reply("Fitur perubahan status dinonaktifkan.")
        target = next((b for b in demo.bookings if re.search(
            rf"(?<![\w-]){re.escape(b.sewa_id.lower())}(?![\w-])", message)), None)
        if not target or target.status != "Aktif":
            return reply("Masukkan kode booking aktif yang ingin dibatalkan.")
        return reply(f"Booking demo {target.sewa_id} dibatalkan.", "cancel_booking",
                     sewa_id=target.sewa_id, unit_id=target.unit_id)

    create = bool(re.match(r"^(?:(?:saya|aku) )?(?:(?:mau|ingin|tolong) )?(?:booking|pesan|sewa)\b", message))
    tool = "create_booking" if create else "check_availability"
    if tool not in demo.enabled:
        return reply("Fitur ini dinonaktifkan di konfigurasi agen.")

    def selection(text: str) -> str:
        match = re.search(r"\bps[45](?:-\d+)?\b", text.lower())
        return match.group() if match else ""

    requested = selection(message)
    if create and not requested:
        for item in reversed(turn.history):
            if item.role == "user" and (requested := selection(item.content)):
                break
    busy = {b.unit_id for b in demo.bookings if b.status == "Aktif"}
    available = [u for u in demo.units if u.status == "Tersedia" and u.unit_id not in busy
                 and (not requested or requested in (u.unit_id.lower(), u.tipe_ps.lower().partition(" ")[0])
                      or u.unit_id.lower().startswith(requested + "-"))]
    if not available:
        return reply("Tidak ada unit demo tersedia untuk pilihan ini.")
    if not create:
        listing = ", ".join(f"{u.unit_id} (Rp{u.tarif:,}/{demo.label})".replace(",", ".") for u in available)
        return reply("Tersedia: " + listing, tool,
                     units=[u.unit_id for u in available])

    duration = re.search(r"\b(\d+)\s*(jam|hari|sesi)\b", message)
    if not duration or duration[2] != demo.label or not 1 <= int(duration[1]) <= 999:
        return reply(f"Sertakan durasi, misalnya Booking 2 {demo.label}.")
    count = int(duration[1])
    unit = available[0]
    start = re.search(r"(?:jam|pukul|mulai)\s+(\d{1,2})[:.](\d{2})", message)
    clock = f"{int(start[1]):02}:{start[2]}" if start else "19:00"
    if not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", clock):
        return reply("Jam mulai tidak valid.")
    try:
        date = datetime.fromisoformat(turn.agent.current_local_datetime_iso).date()
    except ValueError:
        return reply("Waktu lokal tidak valid.")
    if "besok" in message:
        date += timedelta(days=1)
    code = f"{demo.prefix}-{len(demo.bookings)+1:03}"
    cost = count * unit.tarif
    price = f"{cost:,}".replace(",", ".")
    return reply(f"Booking demo {code} untuk {unit.unit_id}, {date} pukul {clock}, "
                 f"{count} {demo.label}. Total Rp{price} atas nama Pelanggan Demo.",
                 tool, sewa_id=code, unit_id=unit.unit_id, tanggal_sewa=str(date),
                 jam_mulai=clock, durasi_jam=count, total_biaya=cost,
                 nama_pelanggan="Pelanggan Demo", nomor_hp="080000000000")
