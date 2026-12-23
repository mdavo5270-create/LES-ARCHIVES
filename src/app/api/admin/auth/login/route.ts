import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { z } from "zod";
import { createAdminSession, verifyPassword } from "@/lib/auth";
import { addAdminIp } from "@/lib/admin-ips";
import { verifyTotpCode } from "@/lib/totp";
import { decryptSecret } from "@/lib/secret-box";
import { getClientIp } from "@/lib/client-ip";
import { prisma } from "@/lib/prisma";
import { getSetting, setSetting } from "@/lib/settings";
import { sendAdminTelegramMessage } from "@/lib/telegram-admin";
import { getAdminHome } from "@/lib/admin-routes";

const schema = z.object({
  identifier: z.string().min(4).max(30),
  password: z.string().min(6).max(120),
  totpCode: z.string().optional(),
  telegramOtp: z.string().optional(),
});

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS_PER_ACCOUNT = 15;
const OTP_TTL_MS = 5 * 60 * 1000;

type StoredOtp = {
  hash: string;
  exp: number;
  attempts: number;
};

function otpKey(userId: string) {
  return `admin_login_otp:${userId}`;
}

function hashOtp(userId: string, code: string) {
  return crypto.createHash("sha256").update(`${userId}:${code}`).digest("hex");
}

async function issueTelegramOtp(userId: string, chatId: string, identifier: string) {
  const code = String(crypto.randomInt(100000, 999999));
  const stored: StoredOtp = {
    hash: hashOtp(userId, code),
    exp: Date.now() + OTP_TTL_MS,
    attempts: 0,
  };
  await setSetting(
    otpKey(userId),
    stored as unknown as import("@prisma/client").Prisma.InputJsonValue
  );
  const send = await sendAdminTelegramMessage({
    chatId,
    message: [
      "🔐 <b>Code de connexion admin</b>",
      "",
      `Compte : <code>${identifier}</code>`,
      `Code : <code>${code}</code>`,
      "",
      "Valide <b>5 minutes</b>. Ne le partage avec personne.",
      "Si tu n'as pas demandé de connexion, ignore ce message.",
    ].join("\n"),
  });
  return send.ok;
}

async function verifyTelegramOtp(
  userId: string,
  code: string
): Promise<{ ok: boolean; error?: string }> {
  const clean = code.replace(/\s+/g, "").trim();
  if (!/^\d{6}$/.test(clean)) return { ok: false, error: "Code invalide (6 chiffres)." };
  const stored = await getSetting<StoredOtp | null>(otpKey(userId), null);
  if (!stored || !stored.hash || !stored.exp) {
    return { ok: false, error: "Aucun code en cours. Recommence la connexion." };
  }
  if (Date.now() > stored.exp) {
    await prisma.setting.deleteMany({ where: { key: otpKey(userId) } });
    return { ok: false, error: "Code expiré. Recommence la connexion." };
  }
  if ((stored.attempts || 0) >= 5) {
    return { ok: false, error: "Trop d'essais sur ce code. Recommence la connexion." };
  }
  const expected = stored.hash;
  const got = hashOtp(userId, clean);
  const match =
    expected.length === got.length &&
    crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(got));
  if (!match) {
    await setSetting(
      otpKey(userId),
      {
        ...stored,
        attempts: (stored.attempts || 0) + 1,
      } as unknown as import("@prisma/client").Prisma.InputJsonValue
    );
    return { ok: false, error: "Code Telegram incorrect." };
  }
  await prisma.setting.deleteMany({ where: { key: otpKey(userId) } });
  return { ok: true };
}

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

    const tgChat = user.telegramAdminChatId?.trim();
    if (tgChat) {
      const otp = (data.telegramOtp || data.totpCode || "").trim();
      if (!otp) {
        const sent = await issueTelegramOtp(user.id, tgChat, user.identifier);
        if (!sent) {
          return NextResponse.json(
            {
              error:
                "Impossible d'envoyer le code sur Telegram. Vérifie le bot admin et le lien /login.",
            },
            { status: 503 }
          );
        }
        return NextResponse.json({
          requiresTelegramOtp: true,
          requiresTwoFactor: true,
          method: "telegram",
          message:
            "Un code à 6 chiffres a été envoyé sur ton Telegram (bot admin). Saisis-le ci-dessous.",
        });
      }
      const check = await verifyTelegramOtp(user.id, otp);
      if (!check.ok) {
        await prisma.adminLoginLog.create({
          data: {
            userId: user.id,
            identifier,
            ip,
            userAgent,
            success: false,
            reason: "INVALID_TELEGRAM_OTP",
          },
        });
        return NextResponse.json(
          {
            error: check.error || "Code Telegram invalide.",
            requiresTelegramOtp: true,
            requiresTwoFactor: true,
            method: "telegram",
          },
          { status: 401 }
        );
      }
    } else if (user.twoFactorEnabled && user.twoFactorSecret) {
      if (!data.totpCode) {
        return NextResponse.json({
          requiresTwoFactor: true,
          method: "totp",
          message: "Saisis le code de ton application Authenticator.",
        });
      }
      const step = verifyTotpCode(decryptSecret(user.twoFactorSecret), data.totpCode);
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
          {
            error: "Code d'authentification à deux facteurs invalide.",
            requiresTwoFactor: true,
            method: "totp",
          },
          { status: 401 }
        );
      }
      await prisma.user.update({
        where: { id: user.id },
        data: { lastTotpStep: step },
      });
    }

    await Promise.all([
      prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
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

    // Enregistre l'IP actuelle pour éviter le deadlock (nouvelle IP mobile / CF).
    if (ip && ip !== "unknown") {
      await addAdminIp(ip).catch((err) => console.error("[Admin Login] addAdminIp", err));
    }

    await createAdminSession(user.id, user.identifier, user.adminRole ?? "ADMIN");

    const role = user.adminRole ?? "ADMIN";
    return NextResponse.json({
      success: true,
      redirectTo: getAdminHome(role),
      admin: {
        identifier: user.identifier,
        firstName: user.firstName,
        lastName: user.lastName,
        adminRole: role,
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
