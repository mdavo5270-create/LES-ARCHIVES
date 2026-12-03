import { NextRequest, NextResponse } from "next/server";
import { processTelegramUpdate, type TelegramUpdate } from "@/lib/telegram-handler";

export async function POST(req: NextRequest) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (secret) {
    const header = req.headers.get("x-telegram-bot-api-secret-token");
    if (header !== secret) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const update = (await req.json().catch(() => null)) as TelegramUpdate | null;
  if (update) {
    await processTelegramUpdate(update);
  }

  return NextResponse.json({ ok: true });
}
