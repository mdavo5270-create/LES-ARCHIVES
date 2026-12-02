import { NextRequest, NextResponse } from "next/server";
import { getWhatsAppConfig } from "@/lib/whatsapp";

/** Vérification du webhook dans le tableau Meta (GET). */
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");
  const expected = getWhatsAppConfig().verifyToken;

  if (!expected) {
    return new NextResponse("Webhook non configuré", { status: 503 });
  }
  if (mode === "subscribe" && token === expected && challenge) {
    return new NextResponse(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }
  return new NextResponse("Forbidden", { status: 403 });
}

/** Accusé de réception des événements. On ne traite pas les messages entrants. */
export async function POST(req: NextRequest) {
  const signature = req.headers.get("x-hub-signature-256");
  if (!signature) {
    return NextResponse.json({ error: "Signature manquante" }, { status: 401 });
  }
  await req.text();
  return NextResponse.json({ ok: true });
}
