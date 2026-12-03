import { prisma } from "./prisma";
import { NotificationType } from "@prisma/client";
import { getTelegramConfig, sendTelegramMessage } from "./telegram";

export async function createNotification(
  userId: string,
  params: {
    type?: NotificationType;
    title: string;
    message: string;
    link?: string;
    telegramMessage?: string;
    forceTelegram?: boolean;
  }
) {
  const notif = await prisma.notification.create({
    data: {
      userId,
      type: params.type ?? "SYSTEM",
      title: params.title,
      message: params.message,
      link: params.link,
    },
  });

  // Envoi Telegram automatique si le compte est associé
  try {
    const [user, tg] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { telegramChatId: true, telegramEnabled: true },
      }),
      getTelegramConfig(),
    ]);

    if (user?.telegramChatId && tg.enabled && tg.botToken) {
      const shouldSend =
        params.forceTelegram ||
        (user.telegramEnabled &&
          (params.type === "RECHARGE"
            ? tg.autoNotifyRecharge
            : params.type === "PURCHASE"
            ? tg.autoNotifyPurchase
            : params.type === "ASSISTANCE"
            ? tg.autoNotifySupport
            : true));

      if (shouldSend) {
        const text =
          params.telegramMessage ||
          `<b>LES ARCHIVES — ${params.title}</b>\n${params.message}`;
        await sendTelegramMessage({
          chatId: user.telegramChatId,
          userId,
          message: text,
        });
      }
    }
  } catch (err) {
    console.error("[Notify Telegram]", err);
  }

  return notif;
}

export async function notifyAdminsTelegram(message: string) {
  try {
    const tg = await getTelegramConfig();
    if (!tg.enabled || !tg.botToken) return;

    const admins = await prisma.user.findMany({
      where: {
        role: "ADMIN",
        isBlocked: false,
        telegramChatId: { not: null },
        telegramEnabled: true,
      },
      select: { id: true, telegramChatId: true },
    });

    for (const a of admins) {
      if (a.telegramChatId) {
        await sendTelegramMessage({
          chatId: a.telegramChatId,
          userId: a.id,
          message,
        });
      }
    }
  } catch (err) {
    console.error("[Notify Admins Telegram]", err);
  }
}

/**
 * Vérifie les accès temporaires expirant dans moins de 4 heures
 * et crée une notification de rappel si nécessaire.
 */
export async function ensureExpiringAccessNotifications(userId: string) {
  const now = new Date();
  const inFourHours = new Date(now.getTime() + 4 * 60 * 60 * 1000);
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const expiringPurchases = await prisma.purchase.findMany({
    where: {
      userId,
      type: "TEMPORARY",
      isActive: true,
      expiresAt: {
        gt: now,
        lte: inFourHours,
      },
    },
    include: { template: { select: { name: true, slug: true } } },
  });

  if (expiringPurchases.length === 0) return;

  const recentNotifs = await prisma.notification.findMany({
    where: {
      userId,
      type: "EXPIRATION",
      createdAt: { gte: oneDayAgo },
    },
    select: { link: true },
  });
  const notifiedLinks = new Set(recentNotifs.map((n) => n.link));

  for (const purchase of expiringPurchases) {
    const link = `/editeur/${purchase.template.slug}`;
    if (!notifiedLinks.has(link) && purchase.expiresAt) {
      const minutesLeft = Math.max(
        1,
        Math.round((purchase.expiresAt.getTime() - now.getTime()) / 60000)
      );
      const timeLabel =
        minutesLeft >= 60
          ? `${Math.floor(minutesLeft / 60)}h${String(minutesLeft % 60).padStart(2, "0")}`
          : `${minutesLeft} min`;
      await createNotification(userId, {
        type: "EXPIRATION",
        title: "Accès temporaire bientôt expiré",
        message: `Votre accès temporaire à « ${purchase.template.name} » expire dans environ ${timeLabel}. Pensez à générer vos derniers PDF ou passer à l'achat définitif.`,
        link,
      });
      notifiedLinks.add(link);
    }
  }
}
