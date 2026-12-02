import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { whatsAppStatus } from "@/lib/whatsapp";

export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }
  return NextResponse.json(whatsAppStatus());
}
