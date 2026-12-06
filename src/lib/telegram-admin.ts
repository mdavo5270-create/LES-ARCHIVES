import { prisma } from "./prisma";
import { getSetting, setSetting } from "./settings";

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
  if (!messageId) return;
  const token = getAdminBotToken();
  if (!token) return;
  await fetch(`https://api.telegram.org/bot${token}/deleteMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, message_id: messageId }),
  }).catch(() => null);
}

/** Supprime les messages récents du bot admin dans ce chat. */
export async function cleanAdminBotChatMessages(chatId: string): Promise<number> {
  const ids = await getSetting<number[]>(ADMIN_MSG_KEY(chatId), []);
  let deleted = 0;
  for (const messageId of ids) {
    await deleteAdminTelegramMessage(chatId, messageId);
    deleted += 1;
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

/** Diffuse un message à tous les admins liés au bot admin. */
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
