import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  generatePassword,
  hashPassword,
  requireAdminPermission,
  revokeUserSessions,
} from "@/lib/auth";
import { setAdminCategoryScope } from "@/lib/admin-scope";
import { ALL_PERMISSIONS } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

const patchSchema = z.object({
  adminRole: z
    .enum(["SUPER_ADMIN", "ADMIN", "FINANCE_MANAGER", "CONTENT_MANAGER", "SUPPORT_AGENT"])
    .optional(),
  permissions: z
    .array(z.enum(ALL_PERMISSIONS as [string, ...string[]]))
    .nullable()
    .optional(),
  isBlocked: z.boolean().optional(),
  resetPassword: z.boolean().optional(),
  /** Catégories autorisées pour CONTENT_MANAGER (IDs). */
  categoryIds: z.array(z.string().min(1)).optional(),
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

    // Garde-fou : on ne peut jamais retirer le dernier Super Administrateur actif.
    const demotes = data.adminRole && data.adminRole !== "SUPER_ADMIN";
    const blocks = data.isBlocked === true;
    if (target.adminRole === "SUPER_ADMIN" && (demotes || blocks)) {
      const otherSupers = await prisma.user.count({
        where: { role: "ADMIN", adminRole: "SUPER_ADMIN", isBlocked: false, id: { not: target.id } },
      });
      if (otherSupers === 0) {
        return NextResponse.json(
          { error: "Impossible : il doit rester au moins un Super Administrateur actif." },
          { status: 400 }
        );
      }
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

    if (data.categoryIds !== undefined) {
      const validCats = await prisma.category.findMany({
        where: { id: { in: data.categoryIds } },
        select: { id: true },
      });
      const validIds = validCats.map((c) => c.id);
      await setAdminCategoryScope(id, validIds);
    }

    const updated = await prisma.user.update({
      where: { id },
      data: updateData,
    });
    // Changement de rôle, blocage ou nouveau mot de passe : toutes les sessions en cours sont révoquées.
    if (newPassword || data.adminRole || data.isBlocked !== undefined || data.permissions !== undefined) {
      await revokeUserSessions(id);
    }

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
          categoryIds: data.categoryIds ?? undefined,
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
