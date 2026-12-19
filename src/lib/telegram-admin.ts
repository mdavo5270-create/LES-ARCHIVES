import { prisma } from "./prisma";
import { getSetting, setSetting } from "./settings";
import { escapeHtml } from "./html";

export function getAdminBotToken(): string {
  return process.env.TELEGRAM_ADMIN_BOT_TOKEN?.trim() || "";
}

export function getAdminBotUsername(): string {
  return process.env.TELEGRAM_ADMIN_BOT_USERNAME?.trim() || "LesArchivesAdminBot";
}

const ADMIN_MSG_KEY = (chatId: string) => `tg_admin_msgs:${chatId}`;

async function rememberAdminMessageId(chatId: string, messageId: number) {
  const prev = await getSetting<number[]>(ADMIN_MSG_KEY(chatId), []);
  const next = [...prev.filter((id) => id !== messageId), messageId].slice(-80);
  await setSetting(ADMIN_MSG_KEY(chatId), next);
}

export async function deleteAdminTelegramMessage(chatId: string, messageId?: number) {
  if (!messageId) return false;
  const token = getAdminBotToken();
  if (!token) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/deleteMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, message_id: messageId }),
    });
    const data = await res.json().catch(() => ({}));
    return Boolean(res.ok && data.ok);
  } catch {
    return false;
  }
}

/**
 * Efface l'historique du chat privé bot↔admin en remontant depuis fromMessageId.
 * En chat privé, le bot peut supprimer les messages (bot + utilisateur).
 */
export async function purgeAdminChatHistory(
  chatId: string,
  fromMessageId: number,
  count = 200
): Promise<number> {
  const token = getAdminBotToken();
  if (!token || !fromMessageId || fromMessageId < 1) return 0;

  const ids: number[] = [];
  for (let i = 0; i < count; i++) {
    const id = fromMessageId - i;
    if (id > 0) ids.push(id);
  }

  let deleted = 0;
  for (let i = 0; i < ids.length; i += 100) {
    const batch = ids.slice(i, i + 100);
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/deleteMessages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, message_ids: batch }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        deleted += batch.length;
        continue;
      }
    } catch {
      // fallback
    }
    for (const messageId of batch) {
      if (await deleteAdminTelegramMessage(chatId, messageId)) deleted += 1;
    }
  }

  await setSetting(ADMIN_MSG_KEY(chatId), []).catch(() => null);
  return deleted;
}

export async function cleanAdminBotChatMessages(chatId: string): Promise<number> {
  const ids = await getSetting<number[]>(ADMIN_MSG_KEY(chatId), []);
  let deleted = 0;
  for (const messageId of ids) {
    if (await deleteAdminTelegramMessage(chatId, messageId)) deleted += 1;
  }
  await setSetting(ADMIN_MSG_KEY(chatId), []);
  return deleted;
}

export async function sendAdminTelegramMessage(params: {
  chatId: string;
  message: string;
  replyMarkup?: Record<string, unknown>;
}): Promise<{ ok: boolean; error?: string; messageId?: number }> {
  const token = getAdminBotToken();
  if (!token) return { ok: false, error: "TELEGRAM_ADMIN_BOT_TOKEN manquant" };

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: params.chatId,
        text: params.message,
        parse_mode: "HTML",
        ...(params.replyMarkup ? { reply_markup: params.replyMarkup } : {}),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.description || `HTTP ${res.status}` };
    }
    const messageId = typeof data.result?.message_id === "number" ? data.result.message_id : undefined;
    if (messageId != null) {
      await rememberAdminMessageId(params.chatId, messageId).catch(() => null);
    }
    return { ok: true, messageId };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : "Erreur réseau" };
  }
}

export async function notifyPaymentRequest(params: {
  source: "site" | "telegram";
  rechargeId: string;
  identifier: string;
  name: string;
  amountFcfa: number;
  credits: number;
  paymentRef?: string | null;
  proofKey?: string | null;
}) {
  const message = [
    "💳 <b>Demande de paiement</b>",
    `Origine : ${params.source === "telegram" ? "bot utilisateur" : "site"}`,
    `Client : <code>${escapeHtml(params.identifier)}</code> ${escapeHtml(params.name)}`,
    `Montant : <b>${params.amountFcfa.toLocaleString("fr-FR")} FCFA</b> (${params.credits} crédits)`,
    `Référence : ${escapeHtml(params.paymentRef || "preuve jointe")}`,
    `ID : <code>${params.rechargeId}</code>`,
    `/valider ${params.rechargeId}`,
    `/rejeter ${params.rechargeId}`,
  ].join("\n");

  const token = getAdminBotToken();
  const admins = await prisma.user.findMany({
    where: { role: "ADMIN", isBlocked: false, telegramAdminChatId: { not: null } },
    select: { telegramAdminChatId: true },
  });
  const chatIds = Array.from(
    new Set(admins.map((a) => a.telegramAdminChatId).filter(Boolean) as string[])
  );
  if (!token || chatIds.length === 0) {
    console.error(
      "[PaymentAlert] bot admin injoignable",
      !token ? "token absent" : "aucun admin lié"
    );
    return;
  }

  await Promise.allSettled(chatIds.map((chatId) => sendAdminTelegramMessage({ chatId, message })));

  if (!params.proofKey) return;
  const { readPrivateFile } = await import("./storage");
  const buf = await readPrivateFile(params.proofKey);
  if (!buf) return;
  const filename = params.proofKey.split("/").pop() || "preuve";
  await Promise.allSettled(
    chatIds.map((chatId) =>
      sendAdminDocument({
        chatId,
        filename,
        buffer: buf,
        caption: `Preuve · ${params.identifier} · ${params.rechargeId}`,
      })
    )
  );
}

async function sendAdminDocument(params: {
  chatId: string;
  filename: string;
  buffer: Buffer;
  caption: string;
}) {
  const token = getAdminBotToken();
  if (!token) return;
  const form = new FormData();
  form.set("chat_id", params.chatId);
  form.set("caption", params.caption);
  form.set("document", new Blob([new Uint8Array(params.buffer)]), params.filename);
  const res = await fetch(`https://api.telegram.org/bot${token}/sendDocument`, {
    method: "POST",
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  const messageId = typeof data.result?.message_id === "number" ? data.result.message_id : undefined;
  if (messageId != null) {
    await rememberAdminMessageId(params.chatId, messageId).catch(() => null);
  }
}

export async function notifyAllAdmins(message: string) {
  const admins = await prisma.user.findMany({
    where: {
      role: "ADMIN",
      isBlocked: false,
      telegramAdminChatId: { not: null },
    },
    select: { telegramAdminChatId: true },
  });
  const chatIds = Array.from(
    new Set(admins.map((a) => a.telegramAdminChatId).filter(Boolean) as string[])
  );
  await Promise.allSettled(
    chatIds.map((chatId) => sendAdminTelegramMessage({ chatId, message }))
  );
}
