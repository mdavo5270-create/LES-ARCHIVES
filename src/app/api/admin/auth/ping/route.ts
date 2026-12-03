import { NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/auth";

/**
 * Maintien d'activité : le middleware renouvelle le cookie (inactivité) sans jamais
 * dépasser la durée absolue de 8 h de la session.
 */
export async function POST() {
  const admin = await getCurrentAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Session expirée" }, { status: 401 });
  }
  return NextResponse.json({ success: true });
}
