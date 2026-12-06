import { prisma } from "./prisma";
import { decryptSecret, encryptSecret } from "./secret-box";
import { processTelegramUpdate, type TelegramUpdate } from "./telegram-handler";
import { sendTelegramMessage } from "./telegram";

const MAX_ATTEMPTS = 5;
const STALE_CLAIM_MS = 10 * 60 * 1000;

/** Persist an encrypted update so Telegram can be acknowledged before processing starts. */
export async function enqueueTelegramUpdate(update: TelegramUpdate) {
  return prisma.telegramUpdate.createMany({
    data: [{
      updateId: BigInt(update.update_id),
      payload: encryptSecret(JSON.stringify(update)),
    }],
    skipDuplicates: true,
  });
}

/** Process a small batch. Conditional claims prevent two function instances handling one row. */
export async function processPendingTelegramUpdates(limit = 5) {
  const staleBefore = new Date(Date.now() - STALE_CLAIM_MS);
  await prisma.telegramUpdate.updateMany({
    where: {
      status: "PROCESSING",
      claimedAt: { lt: staleBefore },
      attempts: { gte: MAX_ATTEMPTS },
    },
    data: {
      status: "FAILED",
      claimedAt: null,
      lastError: "Traitement interrompu plusieurs fois; vérification requise.",
    },
  });
  await prisma.telegramUpdate.updateMany({
    where: {
      status: "PROCESSING",
      claimedAt: { lt: staleBefore },
      attempts: { lt: MAX_ATTEMPTS },
    },
    data: { status: "PENDING", claimedAt: null },
  });

  const pending = await prisma.telegramUpdate.findMany({
    where: { status: "PENDING" },
    orderBy: { createdAt: "asc" },
    take: Math.max(1, Math.min(limit, 20)),
  });

  let processed = 0;
  for (const row of pending) {
    const claimedAt = new Date();
    const claim = await prisma.telegramUpdate.updateMany({
      where: { updateId: row.updateId, status: "PENDING" },
      data: {
        status: "PROCESSING",
        claimedAt,
        attempts: { increment: 1 },
      },
    });
    if (claim.count === 0) continue;

    try {
      const update = JSON.parse(decryptSecret(row.payload)) as TelegramUpdate;
      await processTelegramUpdate(update);
      await prisma.telegramUpdate.update({
        where: { updateId: row.updateId },
        data: {
          status: "PROCESSED",
          payload: "",
          claimedAt: null,
          processedAt: new Date(),
          lastError: null,
        },
      });
      processed += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Erreur Telegram inconnue";
      await prisma.telegramUpdate.update({
        where: { updateId: row.updateId },
        data: {
          status: row.attempts + 1 >= MAX_ATTEMPTS ? "FAILED" : "PENDING",
          claimedAt: null,
          lastError: message.slice(0, 500),
        },
      });
      console.error(`[Telegram Queue] update ${row.updateId} failed:`, message);
      try {
        const failed = JSON.parse(decryptSecret(row.payload)) as TelegramUpdate;
        const failedChat =
          failed.message?.chat?.id ?? failed.callback_query?.message?.chat?.id;
        if (failedChat != null) {
          await sendTelegramMessage({
            chatId: String(failedChat),
            message: "Une erreur interne a empêché la réponse. Réessayez /menu.",
          });
        }
      } catch {
        // ne pas masquer l'erreur d'origine
      }
    }
  }

  return { found: pending.length, processed };
}
