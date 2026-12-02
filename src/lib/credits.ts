import { prisma } from "./prisma";
import { TransactionType, PurchaseType } from "@prisma/client";

/**
 * Ajoute des crédits au portefeuille (recharge validée ou crédit admin)
 */
export async function creditWallet(
  userId: string,
  amount: number,
  type: TransactionType,
  description: string,
  metadata?: Record<string, unknown>,
  rechargeId?: string
) {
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
  });
}

/**
 * Débite des crédits (achat de template)
 */
export async function debitWallet(
  userId: string,
  amount: number,
  type: TransactionType,
  description: string,
  metadata?: Record<string, unknown>
) {
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: userId } });
    if (!user) throw new Error("Utilisateur introuvable");
    if (user.credits < amount) throw new Error("Solde insuffisant");

    const updated = await tx.user.update({
      where: { id: userId },
      data: {
        credits: { decrement: amount },
        totalSpent: { increment: amount },
      },
    });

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
  });
}

/**
 * Achat d'un template (temporaire ou définitif)
 */
export async function purchaseTemplate(
  userId: string,
  templateId: string,
  type: PurchaseType
) {
  const template = await prisma.template.findUnique({
    where: { id: templateId },
  });
  if (!template || !template.isPublished) {
    throw new Error("Template introuvable ou non publié");
  }

  const price =
    type === "TEMPORARY" ? template.temporaryPrice : template.permanentPrice;

  // Vérifier si déjà acheté définitivement
  const existingPermanent = await prisma.purchase.findFirst({
    where: {
      userId,
      templateId,
      type: "PERMANENT",
      isActive: true,
    },
  });
  if (existingPermanent) {
    throw new Error("Vous possédez déjà cet accès définitif");
  }

  // Pour temporaire, vérifier s'il y a un accès encore valide
  if (type === "TEMPORARY") {
    const existingTemp = await prisma.purchase.findFirst({
      where: {
        userId,
        templateId,
        type: "TEMPORARY",
        isActive: true,
        expiresAt: { gt: new Date() },
      },
    });
    if (existingTemp) {
      throw new Error("Vous avez déjà un accès temporaire actif pour ce template");
    }
  }

  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: userId } });
    if (!user || user.credits < price) {
      throw new Error("Solde insuffisant");
    }

    const updated = await tx.user.update({
      where: { id: userId },
      data: {
        credits: { decrement: price },
        totalSpent: { increment: price },
      },
    });

    const expiresAt =
      type === "TEMPORARY"
        ? new Date(Date.now() + 24 * 60 * 60 * 1000)
        : null;

    // Désactiver d'éventuels anciens temporaires expirés
    if (type === "TEMPORARY") {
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
        description: `Achat ${type === "TEMPORARY" ? "temporaire (24h)" : "définitif"} — ${template.name}`,
        status: "COMPLETED",
        metadata: {
          templateId,
          purchaseId: purchase.id,
          purchaseType: type,
        },
      },
    });

    return { purchase, user: updated, template };
  });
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
