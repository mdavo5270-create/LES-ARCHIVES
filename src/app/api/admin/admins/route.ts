import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  generatePassword,
  generateUniqueIdentifier,
  hashPassword,
  requireAdminPermission,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { normalizePhone } from "@/lib/utils";

const createSchema = z.object({
  firstName: z.string().min(2).max(60),
  lastName: z.string().min(2).max(60),
  phone: z.string().min(8).max(25),
  adminRole: z.enum([
    "SUPER_ADMIN",
    "ADMIN",
    "FINANCE_MANAGER",
    "CONTENT_MANAGER",
    "SUPPORT_AGENT",
  ]),
  permissions: z.array(z.string()).optional(),
});

export async function GET() {
  const admin = await requireAdminPermission("admins.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const admins = await prisma.user.findMany({
    where: { role: "ADMIN" },
    select: {
      id: true,
      identifier: true,
      firstName: true,
      lastName: true,
      phone: true,
      adminRole: true,
      permissions: true,
      twoFactorEnabled: true,
      isBlocked: true,
      lastLoginAt: true,
      createdAt: true,
    },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({ admins });
}

export async function POST(req: NextRequest) {
  const admin = await requireAdminPermission("admins.manage");
  if (!admin || admin.adminRole !== "SUPER_ADMIN") {
    return NextResponse.json(
      { error: "Seul le Super Administrateur peut créer des administrateurs." },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const data = createSchema.parse(body);
    const phone = normalizePhone(data.phone);

    const existing = await prisma.user.findUnique({ where: { phone } });
    if (existing) {
      return NextResponse.json(
        { error: "Ce numéro de téléphone est déjà associé à un compte." },
        { status: 409 }
      );
    }

    const identifier = await generateUniqueIdentifier("ADM");
    const plainPassword = generatePassword(14);
    const passwordHash = await hashPassword(plainPassword);

    const created = await prisma.user.create({
      data: {
        identifier,
        firstName: data.firstName.trim(),
        lastName: data.lastName.trim(),
        phone,
        passwordHash,
        role: "ADMIN",
        adminRole: data.adminRole,
        permissions: data.permissions ? data.permissions : undefined,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: admin.id,
        action: "ADMIN_CREATED",
        entity: "User",
        entityId: created.id,
        details: { identifier: created.identifier, adminRole: created.adminRole },
      },
    });

    return NextResponse.json({
      success: true,
      admin: {
        id: created.id,
        identifier: created.identifier,
        firstName: created.firstName,
        lastName: created.lastName,
        adminRole: created.adminRole,
      },
      password: plainPassword,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Données invalides";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
