import { prisma } from "./prisma";
import { Prisma, TransactionType, PurchaseType } from "@prisma/client";
import { getTemporaryHours } from "./settings";
import { createNotification } from "./notifications";

const TX_OPTIONS = { maxWait: 10000, timeout: 25000 };

/**
 * Verrouille la ligne utilisateur pour la durée de la transaction (SELECT ... FOR UPDATE).
 * Sérialise les opérations concurrentes d'un même compte (double achat, double dépense).
 */
async function lockUser(tx: Prisma.TransactionClient, userId: string) {
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
}

/**
 * Ajoute des crédits au portefeuille (recharge validée, remboursement ou crédit admin)
 */
export async function creditWallet(
  userId: string,
  amount: number,
  type: TransactionType,
  description: string,
  metadata?: Record<string, unknown>,
  rechargeId?: string
) {
  if (amount <= 0) throw new Error("Le montant doit être positif");

  return prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id: userId },
      data: {
        credits: { increment: amount },
        ...(type === "RECHARGE" || type === "ADMIN_CREDIT"
          ? { totalRecharged: { increment: amount } }
          : {}),
      },
    });

    await tx.transaction.create({
      data: {
        userId,
        type,
        amount,
        balanceAfter: user.credits,
        description,
        status: "COMPLETED",
        rechargeId,
        metadata: metadata ? (metadata as object) : undefined,
      },
    });

    return user;
  }, TX_OPTIONS);
}

/**
 * Débite des crédits (achat ou débit admin avec justification)
 */
export async function debitWallet(
  userId: string,
  amount: number,
  type: TransactionType,
  description: string,
  metadata?: Record<string, unknown>
) {
  if (amount <= 0) throw new Error("Le montant doit être positif");

  return prisma.$transaction(async (tx) => {
    await lockUser(tx, userId);
    // Débit conditionnel atomique : impossible de passer sous zéro, même en concurrence.
    const res = await tx.user.updateMany({
      where: { id: userId, credits: { gte: amount } },
      data: {
        credits: { decrement: amount },
        ...(type === "PURCHASE" ? { totalSpent: { increment: amount } } : {}),
      },
    });
    if (res.count === 0) {
      const exists = await tx.user.findUnique({ where: { id: userId }, select: { id: true } });
      throw new Error(exists ? "Solde insuffisant" : "Utilisateur introuvable");
    }
    const updated = await tx.user.findUniqueOrThrow({ where: { id: userId } });

    await tx.transaction.create({
      data: {
        userId,
        type,
        amount: -amount,
        balanceAfter: updated.credits,
        description,
        status: "COMPLETED",
        metadata: metadata ? (metadata as object) : undefined,
      },
    });

    return updated;
  }, TX_OPTIONS);
}

/**
 * Ajustement manuel par un administrateur (crédit ou débit avec justification + audit + notification)
 */
export async function adminAdjustCredits(
  adminId: string,
  targetUserId: string,
  amount: number,
  mode: "CREDIT" | "DEBIT",
  reason: string
) {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new Error("Le montant en crédits doit être un entier positif");
  }
  if (!reason.trim()) {
    throw new Error("Une justification est obligatoire");
  }

  const updated = await prisma.$transaction(async (tx) => {
    await lockUser(tx, targetUserId);
    const target = await tx.user.findUnique({ where: { id: targetUserId } });
    if (!target) throw new Error("Utilisateur introuvable");

    if (mode === "DEBIT") {
      const r = await tx.user.updateMany({
        where: { id: targetUserId, credits: { gte: amount } },
        data: { credits: { decrement: amount } },
      });
      if (r.count === 0) {
        throw new Error(`Solde insuffisant (actuel : ${target.credits} crédits)`);
      }
    } else {
      await tx.user.update({
        where: { id: targetUserId },
        data: { credits: { increment: amount }, totalRecharged: { increment: amount } },
      });
    }
    const resUser = await tx.user.findUniqueOrThrow({ where: { id: targetUserId } });

    await tx.transaction.create({
      data: {
        userId: targetUserId,
        type: mode === "CREDIT" ? "ADMIN_CREDIT" : "ADMIN_DEBIT",
        amount: mode === "CREDIT" ? amount : -amount,
        balanceAfter: resUser.credits,
        description: `${mode === "CREDIT" ? "Crédit admin" : "Débit admin"} : ${reason.trim()}`,
        status: "COMPLETED",
        metadata: { adminId, reason: reason.trim() },
      },
    });

    await tx.auditLog.create({
      data: {
        userId: adminId,
        action: mode === "CREDIT" ? "ADMIN_WALLET_CREDIT" : "ADMIN_WALLET_DEBIT",
        entity: "User",
        entityId: targetUserId,
        details: {
          amount,
          reason: reason.trim(),
          balanceBefore: target.credits,
          balanceAfter: resUser.credits,
        },
      },
    });

    return resUser;
  }, TX_OPTIONS);

  await createNotification(targetUserId, {
    type: "RECHARGE",
    title:
      mode === "CREDIT"
        ? "Portefeuille crédité par l'administration"
        : "Ajustement de votre portefeuille",
    message:
      mode === "CREDIT"
        ? `+${amount} crédits ajoutés. Motif : ${reason.trim()}. Nouveau solde : ${updated.credits} crédits.`
        : `-${amount} crédits débités. Motif : ${reason.trim()}. Nouveau solde : ${updated.credits} crédits.`,
    link: "/mon-compte",
    forceTelegram: true,
  });

  return updated;
}

/**
 * Achat d'un template (temporaire ou définitif), atomique côté serveur.
 */
export async function purchaseTemplate(
  userId: string,
  templateId: string,
  type: PurchaseType
) {
  const [tempHours, template] = await Promise.all([
    getTemporaryHours(),
    prisma.template.findUnique({ where: { id: templateId } }),
  ]);
  if (!template || !template.isPublished || !template.isVisible) {
    throw new Error("Template introuvable ou non disponible");
  }
  const price =
    type === "TEMPORARY" ? template.temporaryPrice : template.permanentPrice;

  const txResult = await prisma.$transaction(async (tx) => {
    // Sérialise les achats d'un même utilisateur (anti double-clic / requêtes parallèles).
    await lockUser(tx, userId);

    const activePurchases = await tx.purchase.findMany({
      where: { userId, templateId, isActive: true },
    });
    if (activePurchases.some((p) => p.type === "PERMANENT")) {
      throw new Error("Vous possédez déjà cet accès définitif");
    }
    if (
      type === "TEMPORARY" &&
      activePurchases.some(
        (p) => p.type === "TEMPORARY" && p.expiresAt && p.expiresAt > new Date()
      )
    ) {
      throw new Error("Vous avez déjà un accès temporaire actif pour ce template");
    }

    // Débit conditionnel atomique (jamais de solde négatif ou compte bloqué).
    const debit = await tx.user.updateMany({
      where: { id: userId, isBlocked: false, credits: { gte: price } },
      data: {
        credits: { decrement: price },
        totalSpent: { increment: price },
      },
    });
    if (debit.count === 0) {
      const checkUser = await tx.user.findUnique({
        where: { id: userId },
        select: { isBlocked: true },
      });
      if (!checkUser || checkUser.isBlocked) {
        throw new Error("Compte introuvable ou bloqué");
      }
      throw new Error("Solde insuffisant");
    }
    const updated = await tx.user.findUniqueOrThrow({ where: { id: userId } });

    const expiresAt =
      type === "TEMPORARY"
        ? new Date(Date.now() + tempHours * 60 * 60 * 1000)
        : null;

    if (activePurchases.some((p) => p.type === "TEMPORARY")) {
      await tx.purchase.updateMany({
        where: {
          userId,
          templateId,
          type: "TEMPORARY",
          isActive: true,
        },
        data: { isActive: false },
      });
    }

    const purchase = await tx.purchase.create({
      data: {
        userId,
        templateId,
        type,
        creditsSpent: price,
        expiresAt,
        isActive: true,
      },
    });

    await tx.transaction.create({
      data: {
        userId,
        type: "PURCHASE",
        amount: -price,
        balanceAfter: updated.credits,
        description: `Achat ${type === "TEMPORARY" ? `temporaire (${tempHours}h)` : "définitif"} — ${template.name}`,
        status: "COMPLETED",
        metadata: {
          templateId,
          purchaseId: purchase.id,
          purchaseType: type,
        },
      },
    });

    return { purchase, user: updated, template };
  }, TX_OPTIONS);

  await createNotification(userId, {
    type: "PURCHASE",
    title: "Achat de template confirmé",
    message:
      type === "TEMPORARY"
        ? `Vous disposez maintenant d'un accès temporaire (${tempHours}h) à « ${txResult.template.name} ». Nouveau solde : ${txResult.user.credits} crédits.`
        : `« ${txResult.template.name} » a été ajouté définitivement à votre bibliothèque. Nouveau solde : ${txResult.user.credits} crédits.`,
    link: `/editeur/${txResult.template.slug}`,
  });

  return txResult;
}

/**
 * Vérifie si l'utilisateur a un accès valide à un template
 */
export async function hasAccessToTemplate(
  userId: string,
  templateId: string
): Promise<{ hasAccess: boolean; purchase?: { type: PurchaseType; expiresAt: Date | null } }> {
  const purchase = await prisma.purchase.findFirst({
    where: {
      userId,
      templateId,
      isActive: true,
      OR: [
        { type: "PERMANENT" },
        { type: "TEMPORARY", expiresAt: { gt: new Date() } },
      ],
    },
    orderBy: { createdAt: "desc" },
  });

  if (!purchase) return { hasAccess: false };
  return {
    hasAccess: true,
    purchase: { type: purchase.type, expiresAt: purchase.expiresAt },
  };
}
