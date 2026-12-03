import { NextRequest, NextResponse } from "next/server";
import { getCurrentAdmin, verifyPassword } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildOtpAuthUri, generateTotpSecret, verifyTotpCode } from "@/lib/totp";
import { decryptSecret, encryptSecret } from "@/lib/secret-box";
import { rateLimit, TOO_MANY } from "@/lib/rate-limit";

const pendingKey = (adminId: string) => `2fa_pending:${adminId}`;
const PENDING_TTL_MS = 10 * 60 * 1000;

/**
 * Réauthentification obligatoire pour toute modification du 2FA :
 * mot de passe, + code TOTP courant si le 2FA est déjà actif.
 */
async function reauthenticate(
  adminId: string,
  password: unknown,
  code: unknown
): Promise<{ ok: true } | { ok: false; error: string }> {
  const full = await prisma.user.findUnique({ where: { id: adminId } });
  if (!full) return { ok: false, error: "Compte introuvable" };
  if (typeof password !== "string" || !(await verifyPassword(password, full.passwordHash))) {
    return { ok: false, error: "Mot de passe incorrect." };
  }
  if (full.twoFactorEnabled && full.twoFactorSecret) {
    const step = verifyTotpCode(decryptSecret(full.twoFactorSecret), String(code ?? ""));
    if (step === null || step <= (full.lastTotpStep ?? 0)) {
      return { ok: false, error: "Code TOTP actuel invalide." };
    }
    await prisma.user.update({ where: { id: adminId }, data: { lastTotpStep: step } });
  }
  return { ok: true };
}

/**
 * POST : génère un nouveau secret TOTP EN ATTENTE (l'ancien 2FA reste actif jusqu'à confirmation).
 */
export async function POST(req: NextRequest) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (!(await rateLimit("admin-2fa", admin.id, 5, 15 * 60 * 1000))) {
    return NextResponse.json(TOO_MANY, { status: 429 });
  }

  const body = await req.json().catch(() => ({}));
  const re = await reauthenticate(admin.id, body.password, body.code);
  if (!re.ok) return NextResponse.json({ error: re.error }, { status: 403 });

  const secret = generateTotpSecret();
  await prisma.setting.upsert({
    where: { key: pendingKey(admin.id) },
    update: { value: { secret: encryptSecret(secret), expiresAt: Date.now() + PENDING_TTL_MS } },
    create: {
      key: pendingKey(admin.id),
      value: { secret: encryptSecret(secret), expiresAt: Date.now() + PENDING_TTL_MS },
    },
  });
  await prisma.auditLog.create({
    data: { userId: admin.id, action: "ADMIN_2FA_SETUP_STARTED", entity: "User", entityId: admin.id },
  });

  return NextResponse.json({
    secret,
    otpAuthUri: buildOtpAuthUri(admin.identifier, secret),
  });
}

/**
 * PUT : vérifie un code TOTP sur le secret en attente et active le 2FA
 */
export async function PUT(req: NextRequest) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (!(await rateLimit("admin-2fa", admin.id, 10, 15 * 60 * 1000))) {
    return NextResponse.json(TOO_MANY, { status: 429 });
  }

  const body = await req.json().catch(() => ({}));
  const code = String(body.code || "");

  const row = await prisma.setting.findUnique({ where: { key: pendingKey(admin.id) } });
  const pending = row?.value as { secret?: string; expiresAt?: number } | null;
  if (!pending?.secret || !pending.expiresAt || pending.expiresAt < Date.now()) {
    return NextResponse.json({ error: "Générez d'abord une clé 2FA." }, { status: 400 });
  }

  const secret = decryptSecret(pending.secret);
  const step = verifyTotpCode(secret, code);
  if (step === null) {
    return NextResponse.json({ error: "Code TOTP invalide." }, { status: 400 });
  }

  await prisma.user.update({
    where: { id: admin.id },
    data: { twoFactorSecret: encryptSecret(secret), twoFactorEnabled: true, lastTotpStep: step },
  });
  await prisma.setting.delete({ where: { key: pendingKey(admin.id) } }).catch(() => null);

  await prisma.auditLog.create({
    data: {
      userId: admin.id,
      action: "ADMIN_2FA_ENABLED",
      entity: "User",
      entityId: admin.id,
    },
  });

  return NextResponse.json({ success: true });
}

/**
 * DELETE : désactive le 2FA (mot de passe + code TOTP actuel requis)
 */
export async function DELETE(req: NextRequest) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (!(await rateLimit("admin-2fa", admin.id, 5, 15 * 60 * 1000))) {
    return NextResponse.json(TOO_MANY, { status: 429 });
  }

  const body = await req.json().catch(() => ({}));
  const re = await reauthenticate(admin.id, body.password, body.code);
  if (!re.ok) return NextResponse.json({ error: re.error }, { status: 403 });

  await prisma.user.update({
    where: { id: admin.id },
    data: { twoFactorEnabled: false, twoFactorSecret: null, lastTotpStep: null },
  });

  await prisma.auditLog.create({
    data: {
      userId: admin.id,
      action: "ADMIN_2FA_DISABLED",
      entity: "User",
      entityId: admin.id,
    },
  });

  return NextResponse.json({ success: true });
}
