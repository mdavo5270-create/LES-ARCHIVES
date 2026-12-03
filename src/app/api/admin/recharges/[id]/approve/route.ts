import { NextRequest, NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createNotification } from "@/lib/notifications";

/**
 * Validation atomique de recharge avec verrou anti-double-validation.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdminPermission("finances.manage");
  if (!admin) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }

  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const adminNote =
    typeof body.adminNote === "string" && body.adminNote.trim()
      ? body.adminNote.trim().slice(0, 300)
      : undefined;

  try {
    const result = await prisma.$transaction(async (tx) => {
      // Séparation des tâches : on ne valide pas sa propre recharge.
      const target = await tx.recharge.findUnique({ where: { id }, select: { userId: true } });
      if (target && target.userId === admin.id) {
        throw new Error("Vous ne pouvez pas valider votre propre recharge.");
      }

      // Verrou atomique : ne met à jour que si status === 'PENDING'
      const lock = await tx.recharge.updateMany({
        where: { id, status: "PENDING" },
        data: {
          status: "APPROVED",
          adminNote,
          processedById: admin.id,
          processedAt: new Date(),
        },
      });

      if (lock.count === 0) {
        const exists = await tx.recharge.findUnique({ where: { id } });
        throw new Error(exists ? "Cette recharge a déjà été traitée" : "Recharge introuvable");
      }

      const recharge = await tx.recharge.findUnique({ where: { id } });
      if (!recharge) throw new Error("Recharge introuvable");

      const updatedUser = await tx.user.update({
        where: { id: recharge.userId },
        data: {
          credits: { increment: recharge.credits },
          totalRecharged: { increment: recharge.credits },
        },
      });

      await tx.transaction.create({
        data: {
          userId: recharge.userId,
          type: "RECHARGE",
          amount: recharge.credits,
          balanceAfter: updatedUser.credits,
          description: `Recharge validée — ${recharge.amountFcfa} FCFA`,
          status: "COMPLETED",
          rechargeId: recharge.id,
          metadata: { rechargeId: recharge.id, amountFcfa: recharge.amountFcfa },
        },
      });

      await tx.auditLog.create({
        data: {
          userId: admin.id,
          action: "RECHARGE_APPROVED",
          entity: "Recharge",
          entityId: id,
          details: {
            targetUserId: recharge.userId,
            credits: recharge.credits,
            amountFcfa: recharge.amountFcfa,
            adminNote,
          },
        },
      });

      return { recharge, updatedUser };
    }, { maxWait: 10000, timeout: 25000 });

    await createNotification(result.recharge.userId, {
      type: "RECHARGE",
      title: "Portefeuille crédité",
      message: `Votre recharge de ${result.recharge.amountFcfa.toLocaleString("fr-FR")} FCFA a été validée. +${result.recharge.credits} crédits ajoutés. Nouveau solde : ${result.updatedUser.credits} crédits.`,
      link: "/mon-compte",
    });

    return NextResponse.json({
      success: true,
      newBalance: result.updatedUser.credits,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erreur";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
