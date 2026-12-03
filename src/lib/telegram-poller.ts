import { getTelegramConfig } from "./telegram";
import { processTelegramUpdate, type TelegramUpdate } from "./telegram-handler";

const globalForPoller = globalThis as unknown as {
  __lesArchivesTgPollerStarted?: boolean;
};

async function pollLoop() {
  let offset = 0;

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
  if (globalForPoller.__lesArchivesTgPollerStarted) return;
  globalForPoller.__lesArchivesTgPollerStarted = true;
  void pollLoop();
}
