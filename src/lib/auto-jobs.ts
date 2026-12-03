import { prisma } from "./prisma";
import { createNotification } from "./notifications";

const globalForJobs = globalThis as unknown as {
  __lesArchivesAutoJobsStarted?: boolean;
};

export async function runMaintenanceCycle() {
  const now = new Date();

  await prisma.purchase.updateMany({
    where: {
      type: "TEMPORARY",
      isActive: true,
      expiresAt: { lte: now },
    },
    data: { isActive: false },
  });

  // Purge technique : compteurs de limitation de débit, jetons de liaison Telegram expirés,
  // états de conversation Telegram abandonnés, secrets 2FA en attente expirés.
  await prisma.auditLog
    .deleteMany({
      where: { action: { startsWith: "RL:" }, createdAt: { lt: new Date(now.getTime() - 24 * 60 * 60 * 1000) } },
    })
    .catch(() => null);
  await prisma.telegramLog
    .deleteMany({ where: { createdAt: { lt: new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000) } } })
    .catch(() => null);
  await prisma.telegramUpdate
    .deleteMany({
      where: {
        status: { in: ["PROCESSED", "FAILED"] },
        updatedAt: { lt: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000) },
      },
    })
    .catch(() => null);
  const techRows = await prisma.setting
    .findMany({
      where: {
        OR: [
          { key: { startsWith: "tg_link:" } },
          { key: { startsWith: "tg_state:" } },
          { key: { startsWith: "2fa_pending:" } },
        ],
      },
    })
    .catch(() => []);
  for (const row of techRows) {
    const v = row.value as { expiresAt?: number } | null;
    const expired = typeof v?.expiresAt === "number" && v.expiresAt < now.getTime();
    if (expired) {
      await prisma.setting.delete({ where: { key: row.key } }).catch(() => null);
    }
  }

  const inFourHours = new Date(now.getTime() + 4 * 60 * 60 * 1000);
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const expiring = await prisma.purchase.findMany({
    where: {
      type: "TEMPORARY",
      isActive: true,
      expiresAt: { gt: now, lte: inFourHours },
    },
    include: {
      template: { select: { name: true, slug: true } },
    },
  });

  for (const p of expiring) {
    const link = `/editeur/${p.template.slug}`;
    const already = await prisma.notification.findFirst({
      where: {
        userId: p.userId,
        type: "EXPIRATION",
        link,
        createdAt: { gte: oneDayAgo },
      },
      select: { id: true },
    });
    if (already || !p.expiresAt) continue;

    const minutesLeft = Math.max(
      1,
      Math.round((p.expiresAt.getTime() - now.getTime()) / 60000)
    );
    const timeLabel =
      minutesLeft >= 60
        ? `${Math.floor(minutesLeft / 60)}h${String(minutesLeft % 60).padStart(2, "0")}`
        : `${minutesLeft} min`;

    const msg = `Votre accès temporaire à « ${p.template.name} » expire dans environ ${timeLabel}. Pensez à générer vos derniers PDF ou passer à l'achat définitif.`;

    await createNotification(p.userId, {
      type: "EXPIRATION",
      title: "Accès temporaire bientôt expiré",
      message: msg,
      link,
    });
  }
}

export function startAutoJobs() {
  if (process.env.NODE_ENV === "production") return;
  if (globalForJobs.__lesArchivesAutoJobsStarted) return;
  globalForJobs.__lesArchivesAutoJobsStarted = true;

  setTimeout(() => {
    void runMaintenanceCycle().catch((e) =>
      console.error("[AutoJobs] cycle error:", e)
    );
    setInterval(() => {
      void runMaintenanceCycle().catch((e) =>
        console.error("[AutoJobs] cycle error:", e)
      );
    }, 10 * 60 * 1000);
  }, 15_000);
}
