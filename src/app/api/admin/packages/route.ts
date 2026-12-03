import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  amountFcfa: z.number().int().positive(),
  credits: z.number().int().positive(),
  order: z.number().int().optional(),
  isActive: z.boolean().optional(),
});

export async function GET() {
  const admin = await requireAdminPermission("finances.view");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const packages = await prisma.creditPackage.findMany({
    orderBy: [{ order: "asc" }, { amountFcfa: "asc" }],
  });
  return NextResponse.json({ packages });
}

export async function POST(req: NextRequest) {
  const admin = await requireAdminPermission("finances.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  try {
    const body = await req.json();
    const data = schema.parse(body);

    const pkg = await prisma.creditPackage.create({
      data: {
        amountFcfa: data.amountFcfa,
        credits: data.credits,
        order: data.order ?? 0,
        isActive: data.isActive ?? true,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: admin.id,
        action: "PACKAGE_CREATED",
        entity: "CreditPackage",
        entityId: pkg.id,
        details: { amountFcfa: pkg.amountFcfa, credits: pkg.credits },
      },
    });

    return NextResponse.json({ success: true, package: pkg });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Erreur";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
