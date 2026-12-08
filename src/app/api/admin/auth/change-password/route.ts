import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createAdminSession,
  getCurrentAdmin,
  hashPassword,
  isStrongEnoughPassword,
  revokeUserSessions,
  verifyPassword,
} from "@/lib/auth";
import { rateLimit, TOO_MANY } from "@/lib/rate-limit";
import { prisma } from "@/lib/prisma";
import { getClientIp } from "@/lib/client-ip";

const schema = z.object({
  currentPassword: z.string().min(6).max(120),
  newPassword: z.string().min(8).max(100),
  confirmPassword: z.string().min(8).max(100),
});

export async function POST(req: NextRequest) {
  const admin = await getCurrentAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  }

  const ip = getClientIp(req.headers);
  if (!(await rateLimit("admin-change-password", admin.id, 5, 15 * 60 * 1000))) {
    return NextResponse.json(TOO_MANY, { status: 429 });
  }

  try {
    const body = await req.json();
    const data = schema.parse(body);

    if (data.newPassword !== data.confirmPassword) {
      return NextResponse.json(
        { error: "La confirmation ne correspond pas au nouveau mot de passe." },
        { status: 400 }
      );
    }
    if (data.newPassword === data.currentPassword) {
      return NextResponse.json(
        { error: "Le nouveau mot de passe doit être différent de l'actuel." },
        { status: 400 }
      );
    }
    if (!isStrongEnoughPassword(data.newPassword)) {
      return NextResponse.json(
        {
          error:
            "Le mot de passe doit contenir au moins 8 caractères, dont une lettre et un chiffre.",
        },
        { status: 400 }
      );
    }

    const full = await prisma.user.findUnique({ where: { id: admin.id } });
    if (!full || full.role !== "ADMIN") {
      return NextResponse.json({ error: "Compte introuvable" }, { status: 404 });
    }

    const ok = await verifyPassword(data.currentPassword, full.passwordHash);
    if (!ok) {
      await prisma.adminLoginLog.create({
        data: {
          userId: admin.id,
          identifier: admin.identifier,
          ip,
          success: false,
          reason: "CHANGE_PASSWORD_BAD_CURRENT",
        },
      });
      return NextResponse.json(
        { error: "Mot de passe actuel incorrect." },
        { status: 400 }
      );
    }

    const passwordHash = await hashPassword(data.newPassword);
    await prisma.user.update({
      where: { id: admin.id },
      data: { passwordHash },
    });

    // Invalide toutes les sessions (y compris volées), puis recrée la session admin courante
    await revokeUserSessions(admin.id);
    await createAdminSession(admin.id, admin.identifier, admin.adminRole);

    await prisma.adminLoginLog.create({
      data: {
        userId: admin.id,
        identifier: admin.identifier,
        ip,
        success: true,
        reason: "PASSWORD_CHANGED",
      },
    });

    return NextResponse.json({
      success: true,
      message: "Mot de passe administrateur mis à jour. Les autres sessions sont invalidées.",
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Données invalides" }, { status: 400 });
    }
    console.error("[Admin change-password]", error);
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 });
  }
}
