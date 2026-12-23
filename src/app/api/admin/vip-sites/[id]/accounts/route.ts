import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  requireAdminPermission,
  generatePassword,
  hashPassword,
  generateUniqueIdentifier,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdminPermission("vip.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  const { id } = await params;
  const users = await prisma.user.findMany({
    where: { vipSiteId: id },
    select: {
      id: true,
      identifier: true,
      firstName: true,
      lastName: true,
      isBlocked: true,
      lastLoginAt: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ users });
}

const createSchema = z.object({
  firstName: z.string().min(1).max(60),
  lastName: z.string().min(1).max(60),
  count: z.number().int().min(1).max(20).optional(),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdminPermission("vip.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  const { id } = await params;
  const site = await prisma.vipSite.findUnique({ where: { id } });
  if (!site) return NextResponse.json({ error: "Site VIP introuvable" }, { status: 404 });

  try {
    const body = await req.json();
    const data = createSchema.parse(body);
    const n = data.count ?? 1;
    const created: { identifier: string; password: string; firstName: string; lastName: string }[] =
      [];

    for (let i = 0; i < n; i++) {
      const identifier = await generateUniqueIdentifier("VIP");
      const password = generatePassword(12);
      const passwordHash = await hashPassword(password);
      const phone = `vip-${site.slug}-${identifier.toLowerCase()}`;
      const firstName = n === 1 ? data.firstName.trim() : `${data.firstName.trim()}${i + 1}`;
      const lastName = data.lastName.trim();
      await prisma.user.create({
        data: {
          identifier,
          firstName,
          lastName,
          phone,
          passwordHash,
          role: "USER",
          vipSiteId: site.id,
          credits: 0,
        },
      });
      created.push({ identifier, password, firstName, lastName });
    }

    await prisma.auditLog.create({
      data: {
        userId: admin.id,
        action: "VIP_ACCOUNTS_CREATED",
        entity: "VipSite",
        entityId: site.id,
        details: { count: created.length, identifiers: created.map((c) => c.identifier) },
      },
    });

    return NextResponse.json({
      success: true,
      accounts: created,
      message:
        "Comptes créés. Transmettez identifiant et mot de passe de façon sécurisée. Ils ne seront plus réaffichés.",
    });
  } catch (e) {
    if (e instanceof z.ZodError) {
      return NextResponse.json({ error: "Données invalides" }, { status: 400 });
    }
    console.error("[VIP accounts]", e);
    return NextResponse.json({ error: "Erreur création comptes" }, { status: 500 });
  }
}
