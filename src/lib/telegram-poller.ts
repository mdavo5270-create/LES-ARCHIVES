import { prisma } from "./prisma";
import { getTelegramConfig } from "./telegram";
import { processTelegramUpdate, type TelegramUpdate } from "./telegram-handler";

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
          offset = Math.max(offset, upd.update_id + 1);
          // On acquitte AVANT le traitement : au pire une mise à jour est perdue, jamais rejouée
          // (les actions rejouées — achats, recharges — sont plus dangereuses qu'un message perdu).
          await saveOffset(offset);
          await processTelegramUpdate(upd).catch((err) =>
            console.error("[Telegram Poller] update error:", err)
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
  // À désactiver (TELEGRAM_POLLER=off) en production serverless / multi-instances : utilisez le webhook.
  if (process.env.TELEGRAM_POLLER === "off") return;
  if (globalForPoller.__lesArchivesTgPollerStarted) return;
  globalForPoller.__lesArchivesTgPollerStarted = true;
  void pollLoop();
}
