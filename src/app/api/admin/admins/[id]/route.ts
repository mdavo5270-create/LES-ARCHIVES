import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { generatePassword, hashPassword, requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const patchSchema = z.object({
  adminRole: z
    .enum(["SUPER_ADMIN", "ADMIN", "FINANCE_MANAGER", "CONTENT_MANAGER", "SUPPORT_AGENT"])
    .optional(),
  permissions: z.array(z.string()).nullable().optional(),
  isBlocked: z.boolean().optional(),
  resetPassword: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await requireAdminPermission("admins.manage");
  if (!actor || actor.adminRole !== "SUPER_ADMIN") {
    return NextResponse.json(
      { error: "Seul le Super Administrateur peut modifier les administrateurs." },
      { status: 403 }
    );
  }

  const { id } = await params;
  const target = await prisma.user.findFirst({ where: { id, role: "ADMIN" } });
  if (!target) return NextResponse.json({ error: "Administrateur introuvable" }, { status: 404 });

  try {
    const body = await req.json();
    const data = patchSchema.parse(body);

    if (target.id === actor.id && data.isBlocked) {
      return NextResponse.json(
        { error: "Vous ne pouvez pas bloquer votre propre compte." },
        { status: 400 }
      );
    }

    let newPassword: string | undefined;
    const updateData: Record<string, unknown> = {};
    if (data.adminRole) updateData.adminRole = data.adminRole;
    if (data.permissions !== undefined) updateData.permissions = data.permissions;
    if (typeof data.isBlocked === "boolean") updateData.isBlocked = data.isBlocked;
    if (data.resetPassword) {
      newPassword = generatePassword(14);
      updateData.passwordHash = await hashPassword(newPassword);
    }

    const updated = await prisma.user.update({
      where: { id },
      data: updateData,
    });

    await prisma.auditLog.create({
      data: {
        userId: actor.id,
        action: "ADMIN_UPDATED",
        entity: "User",
        entityId: id,
        details: {
          identifier: updated.identifier,
          adminRole: updated.adminRole,
          isBlocked: updated.isBlocked,
          passwordReset: Boolean(newPassword),
        },
      },
    });

    return NextResponse.json({
      success: true,
      ...(newPassword ? { newPassword } : {}),
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erreur";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
