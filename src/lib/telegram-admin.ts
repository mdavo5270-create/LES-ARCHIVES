import { prisma } from "./prisma";

export function getAdminBotToken(): string {
  return process.env.TELEGRAM_ADMIN_BOT_TOKEN?.trim() || "";
}

export function getAdminBotUsername(): string {
  return process.env.TELEGRAM_ADMIN_BOT_USERNAME?.trim() || "LesArchivesAdminBot";
}

export async function sendAdminTelegramMessage(params: {
  chatId: string;
  message: string;
  replyMarkup?: Record<string, unknown>;
}): Promise<{ ok: boolean; error?: string }> {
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
    return { ok: true };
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
