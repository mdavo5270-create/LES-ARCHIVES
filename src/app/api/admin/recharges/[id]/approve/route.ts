import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { creditWallet } from "@/lib/credits";
import { notifyRecharge } from "@/lib/whatsapp";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentUser();
  if (!admin || admin.role !== "ADMIN") {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }

  const { id } = await params;
  const recharge = await prisma.recharge.findUnique({
    where: { id },
    include: { user: true },
  });

  if (!recharge) {
    return NextResponse.json({ error: "Recharge introuvable" }, { status: 404 });
  }
  if (recharge.status !== "PENDING") {
    return NextResponse.json({ error: "Déjà traitée" }, { status: 400 });
  }

  const updatedUser = await creditWallet(
    recharge.userId,
    recharge.credits,
    "RECHARGE",
    `Recharge validée — ${recharge.amountFcfa} FCFA`,
    { rechargeId: recharge.id, amountFcfa: recharge.amountFcfa },
    recharge.id
  );

  await prisma.recharge.update({
    where: { id },
    data: {
      status: "APPROVED",
      processedById: admin.id,
      processedAt: new Date(),
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: admin.id,
      action: "RECHARGE_APPROVED",
      entity: "Recharge",
      entityId: id,
      details: {
        targetUserId: recharge.userId,
        credits: recharge.credits,
        amountFcfa: recharge.amountFcfa,
      },
    },
  });

  if (recharge.user.whatsappOptIn) {
    await notifyRecharge(
      recharge.user.phone,
      recharge.amountFcfa,
      recharge.credits,
      updatedUser.credits
    );
  }

  return NextResponse.json({ success: true, newBalance: updatedUser.credits });
}
