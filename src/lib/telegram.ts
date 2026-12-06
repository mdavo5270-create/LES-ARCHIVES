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

export async function saveTelegramConfig(cfg: TelegramConfig) {
  await setSetting("telegram_config", cfg as unknown as Prisma.InputJsonValue);
}

function writeTelegramLog(data: Prisma.TelegramLogCreateInput) {
  after(() => {
    prisma.telegramLog.create({ data }).catch((error) => {
      console.error("[TelegramLog] write failed:", error);
    });
  });
}

export function maskToken(token: string): string {
  if (!token) return "";
  if (token.length <= 10) return "••••••••";
  return `${token.slice(0, 6)}••••••••${token.slice(-4)}`;
}

export const maskTelegramToken = maskToken;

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
    form.append("document", new Blob([new Uint8Array(params.buffer)]), params.filename);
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

export async function answerCallbackQuery(
  params: string | { callbackQueryId: string; text?: string; showAlert?: boolean }
) {
  const cfg = await getTelegramConfig();
  if (!cfg.botToken) return;
  const p = typeof params === "string" ? { callbackQueryId: params } : params;
  await fetch(`https://api.telegram.org/bot${cfg.botToken}/answerCallbackQuery`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      callback_query_id: p.callbackQueryId,
      text: p.text,
      show_alert: p.showAlert,
    }),
  }).catch(() => null);
}

export async function downloadTelegramFile(
  fileId: string
): Promise<{ buffer: Buffer; filename: string } | null> {
  const cfg = await getTelegramConfig();
  if (!cfg.botToken) return null;
  const metaRes = await fetch(
    `https://api.telegram.org/bot${cfg.botToken}/getFile?file_id=${encodeURIComponent(fileId)}`,
    { cache: "no-store" }
  );
  const meta = await metaRes.json().catch(() => null);
  const filePath: string | undefined = meta?.result?.file_path;
  if (!meta?.ok || !filePath) return null;
  const fileRes = await fetch(
    `https://api.telegram.org/file/bot${cfg.botToken}/${filePath}`,
    { cache: "no-store" }
  );
  if (!fileRes.ok) return null;
  const buffer = Buffer.from(await fileRes.arrayBuffer());
  const filename = filePath.split("/").pop() || `telegram_${Date.now()}.bin`;
  return { buffer, filename };
}

export async function linkTelegramChat(
  userId: string,
  chatId: string,
  extra: Prisma.UserUpdateInput = {}
) {
  await prisma.$transaction([
    prisma.user.updateMany({
      where: { telegramChatId: chatId, id: { not: userId } },
      data: { telegramChatId: null },
    }),
    prisma.user.update({
      where: { id: userId },
      data: { telegramChatId: chatId, telegramEnabled: true, ...extra },
    }),
  ]);
}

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
  const prev = await getSetting<number[]>(BOT_MSG_KEY(chatId), []);
  const next = [...prev.filter((id) => id !== messageId), messageId].slice(-80);
  await setSetting(BOT_MSG_KEY(chatId), next);
}

export async function cleanBotChatMessages(chatId: string): Promise<number> {
  const ids = await getSetting<number[]>(BOT_MSG_KEY(chatId), []);
  let deleted = 0;
  for (const messageId of ids) {
    await deleteTelegramMessage(chatId, messageId);
    deleted += 1;
  }
  await setSetting(BOT_MSG_KEY(chatId), []);
  return deleted;
}

export async function purgeUserChatHistory(
  chatId: string,
  fromMessageId: number,
  count = 200
): Promise<number> {
  const cfg = await getTelegramConfig();
  if (!cfg.botToken || fromMessageId < 1) return 0;
  const ids: number[] = [];
  for (let i = 0; i < count; i++) {
    const id = fromMessageId - i;
    if (id > 0) ids.push(id);
  }
  let deleted = 0;
  for (let i = 0; i < ids.length; i += 100) {
    const batch = ids.slice(i, i + 100);
    try {
      const res = await fetch(`https://api.telegram.org/bot${cfg.botToken}/deleteMessages`, {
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
    for (const mid of batch) {
      await deleteTelegramMessage(chatId, mid);
      deleted += 1;
    }
  }
  return deleted;
}
