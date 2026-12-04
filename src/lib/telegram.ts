import { Prisma } from "@prisma/client";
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
  const saved = await getSetting<Partial<TelegramConfig>>("telegram_config", {});
  return {
    botToken: saved.botToken || process.env.TELEGRAM_BOT_TOKEN || "",
    botUsername: saved.botUsername || process.env.TELEGRAM_BOT_USERNAME || "",
    enabled: saved.enabled ?? Boolean(process.env.TELEGRAM_BOT_TOKEN),
    autoNotifyRecharge: saved.autoNotifyRecharge !== false,
    autoNotifyPurchase: saved.autoNotifyPurchase !== false,
    autoNotifySupport: saved.autoNotifySupport !== false,
  };
}

export async function saveTelegramConfig(cfg: TelegramConfig) {
  return setSetting("telegram_config", cfg as unknown as Prisma.InputJsonValue);
}

export function maskToken(token: string): string {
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
}): Promise<{ ok: boolean; error?: string }> {
  const cfg = await getTelegramConfig();
  if (!cfg.enabled || !cfg.botToken) {
    await prisma.telegramLog.create({
      data: {
        userId: params.userId,
        chatId: params.chatId,
        message: params.message,
        status: "SKIPPED",
        error: "Bot Telegram désactivé ou token absent",
        sentById: params.sentById,
      },
    });
    return { ok: false, error: "Bot Telegram désactivé ou token non configuré" };
  }

  try {
    const res = await fetch(
      `https://api.telegram.org/bot${cfg.botToken}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: params.chatId,
          text: params.message,
          parse_mode: "HTML",
          ...(params.replyMarkup ? { reply_markup: params.replyMarkup } : {}),
        }),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      const errMsg = data.description || `HTTP ${res.status}`;
      await prisma.telegramLog.create({
        data: {
          userId: params.userId,
          chatId: params.chatId,
          message: params.message,
          status: "FAILED",
          error: errMsg,
          sentById: params.sentById,
        },
      });
      return { ok: false, error: errMsg };
    }

    await prisma.telegramLog.create({
      data: {
        userId: params.userId,
        chatId: params.chatId,
        message: params.message,
        status: "SENT",
        sentById: params.sentById,
      },
    });
    return { ok: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erreur réseau Telegram";
    await prisma.telegramLog.create({
      data: {
        userId: params.userId,
        chatId: params.chatId,
        message: params.message,
        status: "FAILED",
        error: msg,
        sentById: params.sentById,
      },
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
    if (params.caption) form.append("caption", params.caption);
    const blob = new Blob([new Uint8Array(params.buffer)], {
      type: "application/pdf",
    });
    form.append("document", blob, params.filename);

    const res = await fetch(
      `https://api.telegram.org/bot${cfg.botToken}/sendDocument`,
      { method: "POST", body: form }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.description || `HTTP ${res.status}` };
    }
    await prisma.telegramLog.create({
      data: {
        userId: params.userId,
        chatId: params.chatId,
        message: `[PDF] ${params.filename}`,
        status: "SENT",
      },
    });
    return { ok: true };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Erreur envoi PDF",
    };
  }
}

export async function answerCallbackQuery(
  callbackQueryId: string,
  text?: string
) {
  const cfg = await getTelegramConfig();
  if (!cfg.botToken) return;
  await fetch(
    `https://api.telegram.org/bot${cfg.botToken}/answerCallbackQuery`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        callback_query_id: callbackQueryId,
        ...(text ? { text } : {}),
      }),
    }
  ).catch(() => null);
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

/**
 * Lie un chat Telegram à un compte en garantissant qu'un chat n'est lié qu'à UN seul compte
 * (évite l'affichage des données d'un autre compte lorsque plusieurs comptes partagent un chat).
 */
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

/**
 * Secret du webhook Telegram : variable d'environnement TELEGRAM_WEBHOOK_SECRET si définie,
 * sinon secret généré et conservé en base (clé technique "tg_webhook_secret", jamais exportée).
 */
export async function getWebhookSecret(): Promise<{ secret: string | null; source: "env" | "db" | "none" }> {
  const env = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (env && env.length >= 16) return { secret: env, source: "env" };
  const stored = await getSetting<string>("tg_webhook_secret", "");
  if (typeof stored === "string" && stored.length >= 16) return { secret: stored, source: "db" };
  return { secret: null, source: "none" };
}

export async function ensureWebhookSecret(): Promise<string> {
  const cur = await getWebhookSecret();
  if (cur.secret) return cur.secret;
  const generated = (await import("crypto")).randomBytes(24).toString("hex");
  await setSetting("tg_webhook_secret", generated as unknown as Prisma.InputJsonValue);
  return generated;
}
