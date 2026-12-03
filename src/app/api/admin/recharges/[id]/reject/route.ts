import { NextRequest, NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createNotification } from "@/lib/notifications";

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
      : "Paiement non confirmé";

  const lock = await prisma.recharge.updateMany({
    where: { id, status: "PENDING" },
    data: {
      status: "REJECTED",
      adminNote,
      processedById: admin.id,
      processedAt: new Date(),
    },
  });

  if (lock.count === 0) {
    return NextResponse.json({ error: "Impossible de rejeter (déjà traitée ou introuvable)" }, { status: 400 });
  }

  const recharge = await prisma.recharge.findUnique({ where: { id } });
  if (recharge) {
    await prisma.auditLog.create({
      data: {
        userId: admin.id,
        action: "RECHARGE_REJECTED",
        entity: "Recharge",
        entityId: id,
        details: {
          targetUserId: recharge.userId,
          amountFcfa: recharge.amountFcfa,
          adminNote,
        },
      },
    });

    await createNotification(recharge.userId, {
      type: "RECHARGE",
      title: "Demande de recharge rejetée",
      message: `Votre demande de recharge de ${recharge.amountFcfa.toLocaleString("fr-FR")} FCFA a été rejetée. Motif : ${adminNote}.`,
      link: "/mon-compte/recharger",
      forceTelegram: true,
    });
  }

  return NextResponse.json({ success: true });
}
