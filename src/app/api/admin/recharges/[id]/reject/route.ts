import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentUser();
  if (!admin || admin.role !== "ADMIN") {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }

  const { id } = await params;
  const recharge = await prisma.recharge.findUnique({ where: { id } });
  if (!recharge || recharge.status !== "PENDING") {
    return NextResponse.json({ error: "Impossible de rejeter" }, { status: 400 });
  }

  await prisma.recharge.update({
    where: { id },
    data: {
      status: "REJECTED",
      processedById: admin.id,
      processedAt: new Date(),
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: admin.id,
      action: "RECHARGE_REJECTED",
      entity: "Recharge",
      entityId: id,
    },
  });

  return NextResponse.json({ success: true });
}
