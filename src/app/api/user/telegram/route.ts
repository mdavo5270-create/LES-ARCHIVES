import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getTelegramConfig } from "@/lib/telegram";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });

  const cfg = await getTelegramConfig();
  return NextResponse.json({
    telegramChatId: user.telegramChatId,
    telegramEnabled: user.telegramEnabled,
    botUsername: cfg.botUsername || "@LesArchivesNoonBot",
    botEnabled: cfg.enabled,
  });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const action = body.action;

  if (action === "TOGGLE") {
    const next = Boolean(body.telegramEnabled);
    await prisma.user.update({
      where: { id: user.id },
      data: { telegramEnabled: next },
    });
    return NextResponse.json({ success: true, telegramEnabled: next });
  }

  if (action === "UNLINK") {
    await prisma.user.update({
      where: { id: user.id },
      data: { telegramChatId: null },
    });
    return NextResponse.json({ success: true, telegramChatId: null });
  }

  if (action === "CREATE_LINK_TOKEN") {
    const token = `LINK_${crypto.randomBytes(12).toString("hex")}`;
    await prisma.setting.create({
      data: {
        key: `tg_link:${token}`,
        value: {
          userId: user.id,
          expiresAt: Date.now() + 15 * 60 * 1000,
        },
      },
    });
    const cfg = await getTelegramConfig();
    const bot = (cfg.botUsername || "@LesArchivesNoonBot").replace(/^@/, "");
    return NextResponse.json({
      token,
      url: `https://t.me/${bot}?start=${encodeURIComponent(token)}`,
    });
  }

  return NextResponse.json({ error: "Action inconnue" }, { status: 400 });
}
