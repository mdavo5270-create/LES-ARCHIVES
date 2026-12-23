import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyPassword, createSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getClientIp } from "@/lib/client-ip";
import { accountClosedMessage, isUserClosed } from "@/lib/account-ban";

const schema = z.object({
  identifier: z.string().min(5).max(30),
  password: z.string().min(6).max(120),
});

const MAX_ATTEMPTS = 10;
const WINDOW_MS = 15 * 60 * 1000;

const MAX_ATTEMPTS_PER_ACCOUNT = 8;

export async function POST(req: NextRequest) {
  const ip = getClientIp(req.headers);
  if (ip === "unknown" && process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Adresse IP client indisponible" }, { status: 503 });
  }

  try {
    const body = await req.json();
    const data = schema.parse(body);
    const identifier = data.identifier.trim().toUpperCase();

    const since = new Date(Date.now() - WINDOW_MS);
    const recentFails = ip === "unknown" ? 0 : await prisma.auditLog.count({
      where: { action: "USER_LOGIN_FAILED", ip, createdAt: { gte: since } },
    });

    if (recentFails >= MAX_ATTEMPTS) {
      return NextResponse.json(
        {
          error:
            "Trop de tentatives échouées. Veuillez patienter 15 minutes avant de réessayer.",
        },
        { status: 429 }
      );
    }

    const user = await prisma.user.findUnique({ where: { identifier } });

    if (!user) {
      await prisma.auditLog.create({
        data: {
          action: "USER_LOGIN_FAILED",
          entity: "User",
          ip,
          details: { identifier, reason: "UNKNOWN_IDENTIFIER" },
        },
      });
      return NextResponse.json(
        { error: "Identifiant ou mot de passe incorrect." },
        { status: 401 }
      );
    }

    // Limiter par compte et IP évite qu'un tiers bloque le compte depuis une autre adresse.
    const accountFails = await prisma.auditLog.count({
      where: { action: "USER_LOGIN_FAILED", userId: user.id, ip, createdAt: { gte: since } },
    });
    if (accountFails >= MAX_ATTEMPTS_PER_ACCOUNT) {
      return NextResponse.json(
        { error: "Trop de tentatives sur ce compte. Veuillez patienter 15 minutes." },
        { status: 429 }
      );
    }

    const valid = await verifyPassword(data.password, user.passwordHash);
    if (!valid) {
      await prisma.auditLog.create({
        data: {
          userId: user.id,
          action: "USER_LOGIN_FAILED",
          entity: "User",
          entityId: user.id,
          ip,
          details: { identifier, reason: "INVALID_PASSWORD" },
        },
      });
      return NextResponse.json(
        { error: "Identifiant ou mot de passe incorrect." },
        { status: 401 }
      );
    }

    // Les comptes administrateurs doivent passer par l'espace d'administration (2FA, IP, durée de session).
    if (user.isBlocked) {
      const closed = await isUserClosed(user.id);
      if (closed) {
        return NextResponse.json({ error: accountClosedMessage() }, { status: 403 });
      }
      await createSession(user.id, user.identifier, user.role);
      return NextResponse.json({
        success: true,
        supportOnly: true,
        message:
          "Compte bloqué : le catalogue est fermé, mais vous pouvez écrire au support.",
      });
    }

    if (user.vipSiteId) {
      return NextResponse.json(
        {
          error:
            "Compte VIP : utilisez l'URL de votre espace dédié (/v/…), pas la connexion publique.",
        },
        { status: 403 }
      );
    }

    if (user.role === "ADMIN") {
      return NextResponse.json(
        { error: "Identifiant ou mot de passe incorrect." },
        { status: 401 }
      );
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
    await createSession(user.id, user.identifier, user.role);

    return NextResponse.json({
      success: true,
      user: {
        identifier: user.identifier,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        credits: user.credits,
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Données invalides" }, { status: 400 });
    }
    console.error("[Login]", error);
    return NextResponse.json({ error: "Erreur de connexion" }, { status: 500 });
  }
}
