import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { runMaintenanceCycle } from "@/lib/auto-jobs";
import { processPendingTelegramUpdates } from "@/lib/telegram-queue";

export const maxDuration = 60;

function safeEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) {
    if (process.env.NODE_ENV === "production") {
      return NextResponse.json({ error: "CRON_SECRET non configuré" }, { status: 503 });
    }
  } else if (!safeEqual(req.headers.get("authorization") || "", `Bearer ${secret}`)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await runMaintenanceCycle();
  const telegram = await processPendingTelegramUpdates(10);
  return NextResponse.json({ ok: true, telegram });
}
