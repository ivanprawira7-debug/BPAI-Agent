import { db } from "@/lib/server/db";
import { runTelegramAgentTurn } from "@/lib/server/agent-setup";
import {
  createCustomerBooking,
  decideBookingByOwner,
  sendPendingBookingsToOwner,
  type ProposedBookingInput,
} from "@/lib/server/booking-engine";
import {
  ADMIN_CODE_PROMPT_MARKER,
  isAwaitingAdminCode,
  readTelegramHistory,
  saveTelegramExchange,
} from "@/lib/server/telegram-chat";
import {
  readTelegramToken,
  telegramMethod,
  validWebhookSecret,
} from "@/lib/server/telegram-connection";
import {
  isVerifiedOwner,
  revokeOwnerAccess,
  verifyOwnerPairingCode,
  type VerifyPairingResult,
} from "@/lib/server/telegram-owner";
import { cancelPendingOwnerSheetChange, handleOwnerSheetConfirmation, OwnerSheetError, prepareOwnerSheetChange } from "@/lib/server/telegram-owner-sheet";

type TelegramUpdate = {
  update_id?: number;
  message?: {
    text?: string;
    chat?: { id?: number; type?: string };
    from?: { id?: number };
  };
  callback_query?: {
    id?: string;
    data?: string;
    from?: { id?: number };
    message?: {
      message_id?: number;
      chat?: { id?: number; type?: string };
    };
  };
};

function reply(status = 200) {
  return new Response(null, { status });
}

function formatPairingFeedback(result: VerifyPairingResult): string {
  if (result.ok) {
    return [
      "Akun Telegram Anda berhasil diverifikasi sebagai OWNER usaha ini.",
      "",
      "Di chat pribadi ini, Anda dapat:",
      "- Menanyakan daftar tab, kolom, relasi, ringkasan data, data pelanggan, maupun pertanyaan lintas tabel.",
      "- Menerima notifikasi booking baru beserta tombol Setujui / Tolak.",
      "- Mengirim /pending kapan saja untuk melihat ulang booking yang masih menunggu konfirmasi.",
      "- Mengirim /keluaradmin kapan saja untuk mencabut akses owner.",
    ].join("\n");
  }
  if (result.reason === "missing") {
    return "Tidak ada kode pairing aktif. Buat kode sekali pakai terlebih dahulu di menu Integrasi Telegram pada dashboard BPAI.";
  }
  if (result.reason === "expired") {
    return "Kode pairing sudah kedaluwarsa. Silakan buat kode baru dari dashboard BPAI.";
  }
  if (result.reason === "locked") {
    return "Batas percobaan salah untuk kode ini telah habis. Kode otomatis dicabut; silakan buat kode baru di dashboard BPAI.";
  }
  const sisa = result.remainingAttempts !== undefined ? ` Sisa percobaan: ${result.remainingAttempts}.` : "";
  return `Kode pairing tidak cocok.${sisa} Pastikan menggunakan kode sekali pakai dari dashboard, bukan password akun.`;
}

async function resolveWorkspaceOwnerContext(workspaceId: bigint) {
  const [workspace, account] = await Promise.all([
    db().workspace.findUnique({ where: { id: workspaceId }, select: { ownerUserId: true } }),
    db().googleConnection.findFirst({
      where: { workspaceId, status: "active" },
      orderBy: { id: "desc" },
    }),
  ]);
  if (!workspace || !account) return null;
  return {
    ownerUserId: workspace.ownerUserId,
    sheetsOwner: {
      workspaceId,
      connectedById: account.connectedById,
      googleSubject: account.googleSubject,
      email: account.email,
    },
  };
}

export async function POST(request: Request, context: { params: Promise<{ botId: string }> }) {
  const { botId } = await context.params;
  if (!/^\d{1,20}$/.test(botId)) return reply(404);
  const connection = await db().telegramConnection.findUnique({
    where: { telegramBotId: BigInt(botId) },
  });
  if (!connection?.webhookUrl) return reply(404);
  if (
    !(await validWebhookSecret(
      request.headers.get("X-Telegram-Bot-Api-Secret-Token"),
      connection.workspaceId,
      connection.telegramBotId,
    ))
  ) {
    return reply(403);
  }
  if (Number(request.headers.get("content-length") || 0) > 16384) return reply(413);
  const update = (await request.json().catch(() => null)) as TelegramUpdate | null;
  if (!update || !Number.isSafeInteger(update.update_id) || update.update_id! < 0) {
    return reply(400);
  }

  const message = update.message;
  const callbackQuery = update.callback_query;
  if (!message && !callbackQuery) return reply();

  const updateId = BigInt(update.update_id!);
  let record;
  try {
    record = await db().telegramConnectionUpdate.create({
      data: { connectionId: connection.id, updateId, status: "processing" },
    });
  } catch {
    const previous = await db().telegramConnectionUpdate.findUnique({
      where: { connectionId_updateId: { connectionId: connection.id, updateId } },
    });
    if (!previous) return reply(503);
    if (previous.status === "done") return reply();
    if (previous.status === "processing" && Date.now() - previous.updatedAt.getTime() < 120000) {
      return reply(503);
    }
    const claimed = await db().telegramConnectionUpdate.updateMany({
      where: { id: previous.id, status: previous.status, updatedAt: previous.updatedAt },
      data: { status: "processing" },
    });
    if (!claimed.count) return reply(503);
    record = previous;
  }

  try {
    const token = await readTelegramToken(connection.tokenRef, connection.workspaceId);

    // =========================================================================
    // JALUR 1: CALLBACK QUERY (Tombol Setujui / Tolak Booking oleh Owner)
    // =========================================================================
    if (callbackQuery?.id && typeof callbackQuery.data === "string") {
      const cbChat = callbackQuery.message?.chat;
      const fromId = callbackQuery.from?.id;
      const match = callbackQuery.data.match(/^bk:(approve|reject):([A-Za-z0-9_-]{4,48})$/);

      if (!match || cbChat?.type !== "private" || !Number.isSafeInteger(fromId)) {
        await telegramMethod(token, "answerCallbackQuery", {
          callback_query_id: callbackQuery.id,
          text: "Aksi ini hanya berlaku di chat pribadi owner.",
          show_alert: true,
        });
      } else {
        const ownerTelegramId = BigInt(fromId!);
        const verified = await isVerifiedOwner(connection.workspaceId, ownerTelegramId);
        if (!verified) {
          await telegramMethod(token, "answerCallbackQuery", {
            callback_query_id: callbackQuery.id,
            text: "Akses ditolak. Hanya akun Telegram owner terverifikasi yang dapat menyetujui atau menolak booking.",
            show_alert: true,
          });
        } else {
          const ctx = await resolveWorkspaceOwnerContext(connection.workspaceId);
          if (!ctx) throw new Error("Sheets connection missing");
          const decision = match[1] as "approve" | "reject";
          const bookingCode = match[2];
          const res = await decideBookingByOwner({
            owner: ctx.sheetsOwner,
            botToken: token,
            ownerTelegramUserId: ownerTelegramId,
            bookingCode,
            decision,
          });
          await telegramMethod(token, "answerCallbackQuery", {
            callback_query_id: callbackQuery.id,
            text: res.callbackNotice.slice(0, 190),
          });
          if (cbChat.id && callbackQuery.message?.message_id) {
            await telegramMethod(token, "editMessageText", {
              chat_id: cbChat.id,
              message_id: callbackQuery.message.message_id,
              text: res.updatedOwnerText.slice(0, 4000),
            });
          }
        }
      }

      await db().telegramConnectionUpdate.update({
        where: { id: record.id },
        data: { status: "done" },
      });
      return reply();
    }

    // =========================================================================
    // JALUR 2: PESAN TEKS TELEGRAM
    // =========================================================================
    if (
      !message ||
      !Number.isSafeInteger(message.chat?.id) ||
      typeof message.text !== "string" ||
      !message.text.trim()
    ) {
      await db().telegramConnectionUpdate.update({ where: { id: record.id }, data: { status: "done" } });
      return reply();
    }

    const chatId = message.chat!.id!;
    const chatType = message.chat!.type ?? "";
    const text = message.text.trim().slice(0, 1000);
    const fromUserId = Number.isSafeInteger(message.from?.id) ? BigInt(message.from!.id!) : null;

    // Batasi mode owner dan perintah /admin hanya pada chat pribadi!
    if (chatType !== "private") {
      if (/^\/(admin|keluaradmin|pending)(?:@\w+)?(?:\s|$)/i.test(text)) {
        await telegramMethod(token, "sendMessage", {
          chat_id: chatId,
          text: "Mode owner dan perintah /admin hanya dapat digunakan di chat pribadi dengan bot.",
        });
      }
      await db().telegramConnectionUpdate.update({ where: { id: record.id }, data: { status: "done" } });
      return reply();
    }

    const ctx = await resolveWorkspaceOwnerContext(connection.workspaceId);
    const history = await readTelegramHistory(
      connection.workspaceId,
      connection.id,
      BigInt(chatId),
      16,
    ).catch(err => {
      console.error("[telegram-chat] gagal baca riwayat:", err);
      return [];
    });

    let answer = "";
    let shouldPersistExchange = true;

    const deepLinkAdminMatch = text.match(/^\/start\s+admin_([A-Za-z0-9-]{6,20})$/i);
    const inlineAdminMatch = text.match(/^\/admin(?:@\w+)?\s+([A-Za-z0-9-]{6,20})$/i);
    const bareAdminMatch = /^\/admin(?:@\w+)?$/i.test(text);
    const logoutAdminMatch = /^\/keluaradmin(?:@\w+)?$/i.test(text);
    const pendingAdminMatch = /^\/pending(?:@\w+)?$/i.test(text);

    if (deepLinkAdminMatch || inlineAdminMatch) {
      shouldPersistExchange = false;
      const rawCode = (deepLinkAdminMatch?.[1] ?? inlineAdminMatch?.[1] ?? "").trim();
      if (!fromUserId || !ctx) {
        answer = "Tidak dapat memverifikasi identitas akun Telegram saat ini.";
      } else {
        const result = await verifyOwnerPairingCode(
          connection.workspaceId,
          ctx.ownerUserId,
          fromUserId,
          rawCode,
        );
        answer = formatPairingFeedback(result);
      }
    } else if (bareAdminMatch) {
      const alreadyOwner = fromUserId
        ? await isVerifiedOwner(connection.workspaceId, fromUserId)
        : false;
      if (alreadyOwner) {
        answer = [
          "Anda sudah masuk dalam MODE OWNER terverifikasi di chat pribadi ini.",
          "",
          "Silakan langsung tanyakan apa saja mengenai struktur tab, kolom, relasi, data pelanggan, atau ringkasan transaksi lintas tabel.",
          "Ketik /keluaradmin jika ingin mencabut akses owner.",
        ].join("\n");
      } else {
        answer = [
          `${ADMIN_CODE_PROMPT_MARKER} BPAI untuk menautkan akun owner Anda.`,
          "",
          "Cara menautkan:",
          "1. Buka menu Integrasi Telegram di dashboard BPAI.",
          "2. Klik 'Buat kode akses owner'.",
          "3. Klik tautan langsung Telegram atau balas pesan ini dengan kode pairing tersebut (contoh: /admin K7M9-P2QR).",
          "",
          "Jangan pernah mengirim password akun Anda melalui chat.",
        ].join("\n");
      }
    } else if (pendingAdminMatch) {
      shouldPersistExchange = false;
      const verified = fromUserId
        ? await isVerifiedOwner(connection.workspaceId, fromUserId)
        : false;
      if (!verified || !ctx) {
        answer = "Perintah /pending hanya tersedia untuk pemilik usaha yang sudah terverifikasi melalui /admin di chat pribadi.";
      } else {
        const res = await sendPendingBookingsToOwner({
          owner: ctx.sheetsOwner,
          botToken: token,
          ownerChatId: BigInt(chatId),
        });
        answer =
          res.count > 0
            ? `Selesai menampilkan ${res.count} permintaan booking yang masih menunggu konfirmasi. Silakan klik tombol Setujui atau Tolak pada masing-masing pesan di atas.`
            : "Tidak ada permintaan booking yang sedang menunggu konfirmasi saat ini.";
      }
    } else if (logoutAdminMatch) {
      shouldPersistExchange = false;
      if (!fromUserId) {
        answer = "Tidak dapat mengenali akun Telegram Anda.";
      } else {
        const revoked = await revokeOwnerAccess(connection.workspaceId, fromUserId);
        answer = revoked
          ? "Akses owner Anda pada bot ini telah dicabut. Chat Anda kembali ke mode pelanggan biasa."
          : "Akun Telegram Anda saat ini tidak terdaftar sebagai owner aktif.";
      }
    } else if (
      isAwaitingAdminCode(history) &&
      /^[A-Za-z0-9]{4}-?[A-Za-z0-9]{4}$/.test(text) &&
      fromUserId &&
      ctx
    ) {
      shouldPersistExchange = false;
      const result = await verifyOwnerPairingCode(
        connection.workspaceId,
        ctx.ownerUserId,
        fromUserId,
        text,
      );
      answer = formatPairingFeedback(result);
    } else if (/^\/start(?:\s|$)/i.test(text)) {
      const verifiedOwner = fromUserId
        ? await isVerifiedOwner(connection.workspaceId, fromUserId)
        : false;
      answer = verifiedOwner
        ? "Halo Owner! Akun Anda aktif dalam mode owner. Anda bisa bertanya tentang seluruh tab spreadsheet, data pelanggan, atau ringkasan transaksi. Ketik /keluaradmin untuk keluar dari mode owner."
        : "Halo! Selamat datang. Tanyakan layanan, harga, ketersediaan, atau langsung sampaikan jika ingin melakukan booking.";
    } else if (/^\/help(?:\s|$)/i.test(text)) {
      answer =
        "Ketik /layanan, /harga, atau /tersedia, atau langsung tulis pesanan Anda dengan kalimat biasa. Pemilik usaha dapat menggunakan /admin di chat pribadi.";
    } else {
      if (!ctx) throw new Error("Sheets connection missing");
      const prompt = /^\/layanan$/i.test(text)
        ? "Sebutkan daftar layanan atau unit yang tersedia."
        : /^\/harga$/i.test(text)
          ? "Sebutkan daftar layanan dan harganya."
          : /^\/tersedia$/i.test(text)
            ? "Tanyakan unit dan waktu yang ingin diperiksa ketersediaannya."
            : text;

      const callerRole =
        fromUserId && (await isVerifiedOwner(connection.workspaceId, fromUserId))
          ? "owner"
          : "customer";
      const confirmationAnswer = /^(ya|iya|setuju)$/i.test(text) ? "yes"
        : /^(tidak|batal|batalkan)$/i.test(text) ? "no" : null;
      const handledConfirmation = callerRole === "owner" && fromUserId && confirmationAnswer
        ? await handleOwnerSheetConfirmation({ owner: ctx.sheetsOwner, telegramUserId: fromUserId,
          chatId: BigInt(chatId), answer: confirmationAnswer }) : null;
      if (handledConfirmation) {
        answer = handledConfirmation;
      } else {
        if (callerRole === "owner" && fromUserId) {
          await cancelPendingOwnerSheetChange(ctx.sheetsOwner, fromUserId, BigInt(chatId));
        }
        const turn = await runTelegramAgentTurn(ctx.sheetsOwner, {
        message: prompt,
        conversationId: `tg-${connection.id.toString()}-${chatId}`,
        history,
        callerRole,
        });

        if (callerRole === "owner" && fromUserId && turn.action === "tool_call" &&
          turn.toolCall?.toolName === "manage_worksheet_record") {
          try {
            answer = await prepareOwnerSheetChange({ owner: ctx.sheetsOwner, telegramUserId: fromUserId,
              chatId: BigInt(chatId), proposal: turn.toolCall.arguments });
          } catch (error) {
            console.error("[owner-sheet] rencana gagal", error instanceof Error ? error.name : "unknown");
            answer = error instanceof OwnerSheetError ? error.message : "Rencana perubahan belum dapat dibuat. Periksa koneksi Sheet dan coba lagi.";
          }
        } else if (
        callerRole === "customer" &&
        turn.action === "tool_call" &&
        turn.toolCall?.toolName === "create_booking"
      ) {
        const bookingRes = await createCustomerBooking({
          owner: ctx.sheetsOwner,
          connectionId: connection.id,
          botToken: token,
          telegramUpdateId: updateId,
          customerChatId: BigInt(chatId),
          customerTelegramUserId: fromUserId,
          proposed: turn.toolCall.arguments as ProposedBookingInput,
        });
        answer = bookingRes.replyToCustomer;
        } else {
          answer = turn.reply || "Maaf, saya belum dapat memproses pesan Anda saat ini. Silakan ulangi dengan kalimat lain.";
        }
      }
    }

    if (
      !(await telegramMethod(token, "sendMessage", {
        chat_id: chatId,
        text: answer.slice(0, 4000),
      }))
    ) {
      throw new Error("Telegram send failed");
    }

    if (shouldPersistExchange) {
      await saveTelegramExchange({
        workspaceId: connection.workspaceId,
        connectionId: connection.id,
        telegramChatId: BigInt(chatId),
        userText: text,
        assistantText: answer.slice(0, 4000),
      }).catch(err => console.error("[telegram-chat] gagal simpan riwayat:", err));
    }

    await db().telegramConnectionUpdate.update({
      where: { id: record.id },
      data: { status: "done" },
    });
    return reply();
  } catch (err) {
    console.error("[telegram-webhook] error memproses update:", err);
    await db()
      .telegramConnectionUpdate.update({
        where: { id: record.id },
        data: { status: "failed" },
      })
      .catch(() => null);
    return reply(503);
  }
}
