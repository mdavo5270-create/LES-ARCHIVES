import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  identifier: z.string().min(4).max(30),
  phone: z.string().min(8).max(25),
  reason: z.string().max(500).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const data = schema.parse(body);
    const identifier = data.identifier.trim().toUpperCase();
    const phone = data.phone.replace(/[\s\-().]/g, "").trim();

    const admin = await prisma.user.findFirst({
      where: { identifier, phone, role: "ADMIN" },
    });

    await prisma.auditLog.create({
      data: {
        userId: admin?.id,
        action: "ADMIN_RECOVERY_REQUESTED",
        entity: "User",
        entityId: admin?.id,
        details: {
          identifier,
          phone,
          matched: Boolean(admin),
          reason: data.reason || "Accès administrateur perdu",
        },
      },
    });

    if (admin) {
      await prisma.assistanceRequest.create({
        data: {
          userId: admin.id,
          category: "ACCOUNT_RECOVERY",
          firstName: admin.firstName,
          lastName: admin.lastName,
          phone: admin.phone,
          message: `[ADMIN RECOVERY] ${data.reason || "Demande de réinitialisation d'accès administrateur."}`,
          status: "OPEN",
        },
      });
    }

    return NextResponse.json({
      success: true,
      message:
        "Si ces informations correspondent à un administrateur, la demande a été enregistrée pour intervention du Super Administrateur.",
    });
  } catch {
    return NextResponse.json({ error: "Données invalides" }, { status: 400 });
  }
}
