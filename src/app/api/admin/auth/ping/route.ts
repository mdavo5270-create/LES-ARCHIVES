import { NextResponse } from "next/server";
import { createAdminSession, getCurrentAdmin } from "@/lib/auth";

export async function POST() {
  const admin = await getCurrentAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Session expirée" }, { status: 401 });
  }
  await createAdminSession(admin.id, admin.identifier, admin.adminRole);
  return NextResponse.json({ success: true });
}
