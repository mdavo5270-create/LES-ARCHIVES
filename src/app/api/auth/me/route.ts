import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { user: null },
      { status: 401, headers: { "Cache-Control": "private, no-store" } }
    );
  }
  const unreadCount = await prisma.notification.count({
    where: { userId: user.id, isRead: false },
  }).catch(() => 0);
  return NextResponse.json(
    { user, unreadCount },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
