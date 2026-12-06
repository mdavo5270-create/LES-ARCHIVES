import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleAdminTelegramUpdate } from "@/lib/telegram-admin-handler";

export const maxDuration = 60;

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

export async function POST(req: NextRequest) {
  const secret = process.env.TELEGRAM_ADMIN_WEBHOOK_SECRET;
  if (!secret || secret.length < 16) {
    return NextResponse.json({ error: "Webhook admin non configuré" }, { status: 503 });
  }
  const header = req.headers.get("x-telegram-bot-api-secret-token") || "";
  if (!safeEqual(header, secret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const update = z
    .object({ update_id: z.number().int().nonnegative().safe() })
    .passthrough()
    .safeParse(body);
  if (!update.success) {
    return NextResponse.json({ error: "Mise à jour invalide" }, { status: 400 });
  }

  // Traitement synchrone (comme le bot user) : after() est parfois coupé sur Vercel
  try {
    await handleAdminTelegramUpdate(
      update.data as Parameters<typeof handleAdminTelegramUpdate>[0]
    );
  } catch (error) {
    console.error("[Admin Telegram]", error);
  }

  return NextResponse.json({ ok: true }, { status: 200 });
}
