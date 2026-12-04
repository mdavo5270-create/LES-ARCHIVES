import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { processTelegramUpdate, type TelegramUpdate } from "@/lib/telegram-handler";
import { getWebhookSecret } from "@/lib/telegram";

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

export async function POST(req: NextRequest) {
  // Fail closed : sans secret configuré, le webhook est désactivé (l'identité Telegram = chat_id,
  // un webhook ouvert permettrait d'usurper n'importe quel utilisateur lié).
  const { secret } = await getWebhookSecret();
  if (!secret) {
    return NextResponse.json({ error: "Webhook non configuré" }, { status: 503 });
  }
  const header = req.headers.get("x-telegram-bot-api-secret-token") || "";
  if (!safeEqual(header, secret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const update = (await req.json().catch(() => null)) as TelegramUpdate | null;
  if (update) {
    await processTelegramUpdate(update);
  }

  return NextResponse.json({ ok: true });
}
