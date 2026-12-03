import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminSession, verifyPassword } from "@/lib/auth";
import { verifyTotpCode } from "@/lib/totp";
import { decryptSecret } from "@/lib/secret-box";
import { getClientIp } from "@/lib/client-ip";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  identifier: z.string().min(4).max(30),
  password: z.string().min(6).max(120),
  totpCode: z.string().optional(),
});

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

const MAX_ATTEMPTS_PER_ACCOUNT = 15; // seuil plus haut que par IP : évite qu'un tiers verrouille un admin en 5 essais

export async function POST(req: NextRequest) {
  const ip = getClientIp(req.headers);
  if (ip === "unknown" && process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Adresse IP client indisponible" }, { status: 503 });
  }
  const userAgent = req.headers.get("user-agent")?.slice(0, 250) || undefined;

  try {
    const body = await req.json();
    const data = schema.parse(body);
    const identifier = data.identifier.trim().toUpperCase();

    const since = new Date(Date.now() - WINDOW_MS);
    const [failsByIp, failsByAccount] = await Promise.all([
      prisma.adminLoginLog.count({
        where: { success: false, createdAt: { gte: since }, ip },
      }),
      prisma.adminLoginLog.count({
        where: { success: false, createdAt: { gte: since }, identifier, ip },
      }),
    ]);

    if (failsByIp >= MAX_ATTEMPTS || failsByAccount >= MAX_ATTEMPTS_PER_ACCOUNT) {
      return NextResponse.json(
        {
          error:
            "Trop de tentatives échouées. Accès temporairement bloqué pendant 15 minutes.",
        },
        { status: 429 }
      );
    }

    const user = await prisma.user.findUnique({ where: { identifier } });

    if (!user || user.role !== "ADMIN") {
      await prisma.adminLoginLog.create({
        data: {
          userId: user?.id,
          identifier,
          ip,
          userAgent,
          success: false,
          reason: user ? "NON_ADMIN_ACCOUNT" : "UNKNOWN_IDENTIFIER",
        },
      });
      return NextResponse.json(
        { error: "Accès réservé aux administrateurs. Identifiants invalides." },
        { status: 401 }
      );
    }

    if (user.isBlocked) {
      await prisma.adminLoginLog.create({
        data: {
          userId: user.id,
          identifier,
          ip,
          userAgent,
          success: false,
          reason: "ADMIN_BLOCKED",
        },
      });
      return NextResponse.json(
        { error: "Ce compte administrateur est désactivé." },
        { status: 403 }
      );
    }

    const valid = await verifyPassword(data.password, user.passwordHash);
    if (!valid) {
      await prisma.adminLoginLog.create({
        data: {
          userId: user.id,
          identifier,
          ip,
          userAgent,
          success: false,
          reason: "INVALID_PASSWORD",
        },
      });
      return NextResponse.json(
        { error: "Identifiant ou mot de passe incorrect." },
        { status: 401 }
      );
    }

    if (user.twoFactorEnabled && user.twoFactorSecret) {
      if (!data.totpCode) {
        return NextResponse.json({ requiresTwoFactor: true });
      }
      const step = verifyTotpCode(decryptSecret(user.twoFactorSecret), data.totpCode);
      // Rejeu interdit : un pas TOTP déjà consommé est refusé.
      const ok2fa = step !== null && step > (user.lastTotpStep ?? 0);
      if (!ok2fa) {
        await prisma.adminLoginLog.create({
          data: {
            userId: user.id,
            identifier,
            ip,
            userAgent,
            success: false,
            reason: "INVALID_2FA",
          },
        });
        return NextResponse.json(
          { error: "Code d'authentification à deux facteurs invalide.", requiresTwoFactor: true },
          { status: 401 }
        );
      }
    }

    await Promise.all([
      prisma.user.update({
        where: { id: user.id },
        data: {
          lastLoginAt: new Date(),
          ...(user.twoFactorEnabled && user.twoFactorSecret
            ? { lastTotpStep: verifyTotpCode(decryptSecret(user.twoFactorSecret), data.totpCode ?? "") ?? undefined }
            : {}),
        },
      }),
      prisma.adminLoginLog.create({
        data: {
          userId: user.id,
          identifier,
          ip,
          userAgent,
          success: true,
        },
      }),
    ]);

    await createAdminSession(user.id, user.identifier, user.adminRole ?? "ADMIN");

    return NextResponse.json({
      success: true,
      admin: {
        identifier: user.identifier,
        firstName: user.firstName,
        lastName: user.lastName,
        adminRole: user.adminRole ?? "ADMIN",
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Données invalides" }, { status: 400 });
    }
    console.error("[Admin Login]", error);
    return NextResponse.json({ error: "Erreur de connexion" }, { status: 500 });
  }
}
