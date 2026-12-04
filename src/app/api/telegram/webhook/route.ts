import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { enqueueTelegramUpdate, processPendingTelegramUpdates } from "@/lib/telegram-queue";

export const maxDuration = 60;

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

export async function POST(req: NextRequest) {
  // Fail closed : sans secret configuré, le webhook est désactivé (l'identité Telegram = chat_id,
  // un webhook ouvert permettrait d'usurper n'importe quel utilisateur lié).
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret || secret.length < 16) {
    return NextResponse.json({ error: "Webhook non configuré" }, { status: 503 });
  }
  const header = req.headers.get("x-telegram-bot-api-secret-token") || "";
  if (!safeEqual(header, secret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const update = z.object({ update_id: z.number().int().nonnegative().safe() }).passthrough().safeParse(body);
  if (!update.success) return NextResponse.json({ error: "Mise à jour invalide" }, { status: 400 });

  await enqueueTelegramUpdate(update.data as Parameters<typeof enqueueTelegramUpdate>[0]);
  // Traiter dans la requête. after() était coupé sur Vercel : les messages restaient PENDING
  // et le bot utilisateur ne répondait plus.
  try {
    await processPendingTelegramUpdates(8);
  } catch (error) {
    console.error("[Telegram Queue] processing failed:", error);
  }

  return NextResponse.json({ ok: true }, { status: 200 });
}
