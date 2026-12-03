import { NextRequest, NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildOtpAuthUri, generateTotpSecret, verifyTotpCode } from "@/lib/totp";

/**
 * POST : génère un nouveau secret TOTP en attente d'activation
 */
export async function POST() {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });

  const secret = generateTotpSecret();
  await prisma.user.update({
    where: { id: admin.id },
    data: { twoFactorSecret: secret, twoFactorEnabled: false },
  });

  return NextResponse.json({
    secret,
    otpAuthUri: buildOtpAuthUri(admin.identifier, secret),
  });
}

/**
 * PUT : vérifie un code TOTP et active le 2FA
 */
export async function PUT(req: NextRequest) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const code = String(body.code || "");

  const full = await prisma.user.findUnique({ where: { id: admin.id } });
  if (!full?.twoFactorSecret) {
    return NextResponse.json({ error: "Générez d'abord une clé 2FA." }, { status: 400 });
  }

  if (!verifyTotpCode(full.twoFactorSecret, code)) {
    return NextResponse.json({ error: "Code TOTP invalide." }, { status: 400 });
  }

  await prisma.user.update({
    where: { id: admin.id },
    data: { twoFactorEnabled: true },
  });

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
 * DELETE : désactive le 2FA
 */
export async function DELETE() {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });

  await prisma.user.update({
    where: { id: admin.id },
    data: { twoFactorEnabled: false, twoFactorSecret: null },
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
