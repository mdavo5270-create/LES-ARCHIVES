import { NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await getCurrentAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: admin.id },
    select: {
      identifier: true,
      twoFactorEnabled: true,
      telegramAdminChatId: true,
    },
  });

  if (!user) {
    return NextResponse.json({ error: "Compte introuvable" }, { status: 404 });
  }

  const telegramLinked = Boolean(user.telegramAdminChatId?.trim());

  if (telegramLinked && !user.twoFactorEnabled) {
    await prisma.user.update({
      where: { id: admin.id },
      data: { twoFactorEnabled: true },
    });
  }

  const active = telegramLinked || user.twoFactorEnabled;

  return NextResponse.json(
    {
      identifier: user.identifier,
      telegramLinked,
      twoFactorEnabled: telegramLinked ? true : user.twoFactorEnabled,
      active,
      method: telegramLinked ? "telegram" : user.twoFactorEnabled ? "totp" : "none",
      label: telegramLinked
        ? "Activée (Telegram)"
        : user.twoFactorEnabled
          ? "Activée (Authenticator)"
          : "Désactivée",
    },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    }
  );
}
