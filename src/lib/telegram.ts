import { Prisma } from "@prisma/client";
import { after } from "next/server";
import { prisma } from "./prisma";
import { getSetting, setSetting } from "./settings";

export interface TelegramConfig {
  botToken: string;
  botUsername: string;
  enabled: boolean;
  autoNotifyRecharge: boolean;
  autoNotifyPurchase: boolean;
  autoNotifySupport: boolean;
}

export const DEFAULT_TELEGRAM_CONFIG: TelegramConfig = {
  botToken: "",
  botUsername: "",
  enabled: false,
  autoNotifyRecharge: true,
  autoNotifyPurchase: true,
  autoNotifySupport: true,
};

export async function getTelegramConfig(): Promise<TelegramConfig> {
  const envToken = process.env.TELEGRAM_BOT_TOKEN?.trim() || "";
  const envUser = process.env.TELEGRAM_BOT_USERNAME?.trim() || "";
  const saved = await getSetting<Partial<TelegramConfig>>("telegram_config", {});
  return {
    ...DEFAULT_TELEGRAM_CONFIG,
    ...saved,
    botToken: envToken || saved.botToken || "",
    botUsername: envUser || saved.botUsername || "",
    enabled: Boolean(envToken || saved.enabled),
  };
}

function writeTelegramLog(data: Prisma.TelegramLogCreateInput) {
  after(() => {
    prisma.telegramLog.create({ data }).catch((error) => {
      console.error("[TelegramLog] write failed:", error);
    });
  });
}

export function maskTelegramToken(token: string): string {
  if (!token) return "";
  if (token.length <= 10) return "••••••••";
  return `${token.slice(0, 6)}••••••••${token.slice(-4)}`;
}

export async function sendTelegramMessage(params: {
  chatId: string;
  message: string;
  userId?: string;
  sentById?: string;
  replyMarkup?: Record<string, unknown>;
}): Promise<{ ok: boolean; error?: string; messageId?: number }> {
  const cfg = await getTelegramConfig();
  if (!cfg.enabled || !cfg.botToken) {
    writeTelegramLog({
      userId: params.userId,
      chatId: params.chatId,
      message: params.message,
      status: "SKIPPED",
      error: "Bot Telegram désactivé ou token absent",
      sentById: params.sentById,
    });
    return { ok: false, error: "Bot Telegram désactivé ou token non configuré" };
  }

  try {
    const res = await fetch(`https://api.telegram.org/bot${cfg.botToken}/sendMessage`, {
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
      const errMsg = data.description || `HTTP ${res.status}`;
      writeTelegramLog({
        userId: params.userId,
        chatId: params.chatId,
        message: params.message,
        status: "FAILED",
        error: errMsg,
        sentById: params.sentById,
      });
      return { ok: false, error: errMsg };
    }

    const messageId = typeof data.result?.message_id === "number" ? data.result.message_id : undefined;
    if (messageId != null) {
      await rememberBotMessageId(params.chatId, messageId).catch(() => null);
    }
    writeTelegramLog({
      userId: params.userId,
      chatId: params.chatId,
      message: params.message,
      status: "SENT",
      sentById: params.sentById,
    });
    return { ok: true, messageId };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erreur réseau Telegram";
    writeTelegramLog({
      userId: params.userId,
      chatId: params.chatId,
      message: params.message,
      status: "FAILED",
      error: msg,
      sentById: params.sentById,
    });
    return { ok: false, error: msg };
  }
}

export async function answerCallbackQuery(params: {
  callbackQueryId: string;
  text?: string;
  showAlert?: boolean;
}) {
  const cfg = await getTelegramConfig();
  if (!cfg.botToken) return;
  await fetch(`https://api.telegram.org/bot${cfg.botToken}/answerCallbackQuery`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      callback_query_id: params.callbackQueryId,
      text: params.text,
      show_alert: params.showAlert,
    }),
  }).catch(() => null);
}

export async function downloadTelegramFile(fileId: string): Promise<Buffer | null> {
  const cfg = await getTelegramConfig();
  if (!cfg.botToken) return null;
  const metaRes = await fetch(`https://api.telegram.org/bot${cfg.botToken}/getFile?file_id=${fileId}`);
  const meta = await metaRes.json().catch(() => ({}));
  const path = meta?.result?.file_path;
  if (!path) return null;
  const fileRes = await fetch(`https://api.telegram.org/file/bot${cfg.botToken}/${path}`);
  if (!fileRes.ok) return null;
  return Buffer.from(await fileRes.arrayBuffer());
}

export async function sendTelegramDocument(params: {
  chatId: string;
  filename: string;
  buffer: Buffer;
  caption?: string;
  userId?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const cfg = await getTelegramConfig();
  if (!cfg.enabled || !cfg.botToken) {
    return { ok: false, error: "Bot Telegram désactivé" };
  }
  try {
    const form = new FormData();
    form.append("chat_id", params.chatId);
    form.append("document", new Blob([params.buffer]), params.filename);
    if (params.caption) form.append("caption", params.caption);
    const res = await fetch(`https://api.telegram.org/bot${cfg.botToken}/sendDocument`, {
      method: "POST",
      body: form,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.description || `HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : "Erreur réseau" };
  }
}

export async function linkTelegramChat(
  userId: string,
  chatId: string,
  extra?: { telegramEnabled?: boolean }
) {
  await prisma.$transaction([
    prisma.user.updateMany({
      where: { telegramChatId: chatId, NOT: { id: userId } },
      data: { telegramChatId: null },
    }),
    prisma.user.update({
      where: { id: userId },
      data: { telegramChatId: chatId, telegramEnabled: true, ...extra },
    }),
  ]);
}

/** Supprime un message du chat (ex: message contenant un mot de passe saisi par l'utilisateur). */
export async function deleteTelegramMessage(chatId: string, messageId?: number) {
  if (!messageId) return;
  const cfg = await getTelegramConfig();
  if (!cfg.botToken) return;
  await fetch(`https://api.telegram.org/bot${cfg.botToken}/deleteMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, message_id: messageId }),
  }).catch(() => null);
}

const BOT_MSG_KEY = (chatId: string) => `tg_bot_msgs:${chatId}`;

async function rememberBotMessageId(chatId: string, messageId: number) {
  const key = BOT_MSG_KEY(chatId);
  const prev = await getSetting<number[]>(key, []);
  const next = [...prev.filter((id) => id !== messageId), messageId].slice(-80);
  await setSetting(key, next);
}

/** Supprime les messages récents envoyés par le bot dans ce chat + oublie les IDs. */
export async function cleanBotChatMessages(chatId: string): Promise<number> {
  const key = BOT_MSG_KEY(chatId);
  const ids = await getSetting<number[]>(key, []);
  let deleted = 0;
  for (const messageId of ids) {
    try {
      await deleteTelegramMessage(chatId, messageId);
      deleted += 1;
    } catch {
      // ignore
    }
  }
  await setSetting(key, []);
  return deleted;
}
