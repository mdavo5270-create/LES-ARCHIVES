import { prisma } from "./prisma";
import { getTelegramConfig } from "./telegram";
import { enqueueTelegramUpdate, processPendingTelegramUpdates } from "./telegram-queue";
import type { TelegramUpdate } from "./telegram-handler";

const globalForPoller = globalThis as unknown as {
  __lesArchivesTgPollerStarted?: boolean;
};

const OFFSET_KEY = "tg_poll_offset";

async function loadOffset(): Promise<number> {
  const row = await prisma.setting.findUnique({ where: { key: OFFSET_KEY } }).catch(() => null);
  return typeof row?.value === "number" ? row.value : 0;
}

async function saveOffset(offset: number) {
  await prisma.setting
    .upsert({ where: { key: OFFSET_KEY }, update: { value: offset }, create: { key: OFFSET_KEY, value: offset } })
    .catch(() => null);
}

async function pollLoop() {
  // Offset persisté : un redémarrage ne rejoue plus les mises à jour déjà traitées.
  let offset = await loadOffset();

  while (true) {
    try {
      const cfg = await getTelegramConfig();
      if (!cfg.enabled || !cfg.botToken) {
        await new Promise((r) => setTimeout(r, 10_000));
        continue;
      }

      const whRes = await fetch(
        `https://api.telegram.org/bot${cfg.botToken}/getWebhookInfo`,
        { cache: "no-store" }
      );
      const wh = await whRes.json().catch(() => ({}));
      if (wh?.result?.url) {
        await new Promise((r) => setTimeout(r, 30_000));
        continue;
      }

      const params = new URLSearchParams({
        timeout: "20",
        offset: String(offset),
        allowed_updates: JSON.stringify(["message", "callback_query"]),
      });
      const res = await fetch(
        `https://api.telegram.org/bot${cfg.botToken}/getUpdates?${params.toString()}`,
        { cache: "no-store" }
      );
      const data = await res.json().catch(() => ({}));

      if (res.ok && data?.ok && Array.isArray(data.result)) {
        const updates: TelegramUpdate[] = data.result;
        for (const upd of updates) {
          // Persist before advancing the Telegram offset. Replayed poll results are
          // harmless because update_id is the queue's primary key.
          await enqueueTelegramUpdate(upd);
          offset = Math.max(offset, upd.update_id + 1);
          await saveOffset(offset);
          await processPendingTelegramUpdates(1).catch((err) =>
            console.error("[Telegram Poller] queue error:", err)
          );
        }
      } else {
        await new Promise((r) => setTimeout(r, 5_000));
      }
    } catch {
      await new Promise((r) => setTimeout(r, 5_000));
    }
  }
}

export function startTelegramPoller() {
  // Opt-in only in production serverless; use the webhook there by default.
  if (process.env.TELEGRAM_POLLER === "off") return;
  if (process.env.NODE_ENV === "production" && process.env.TELEGRAM_POLLER !== "on") return;
  if (globalForPoller.__lesArchivesTgPollerStarted) return;
  globalForPoller.__lesArchivesTgPollerStarted = true;
  void pollLoop();
}
