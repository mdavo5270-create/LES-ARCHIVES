import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getTelegramConfig, sendTelegramMessage } from "@/lib/telegram";

const schema = z.object({
  title: z.string().min(2).max(150),
  message: z.string().min(2).max(2000),
  channel: z.enum(["IN_APP", "TELEGRAM", "BOTH"]).default("IN_APP"),
});

export async function GET() {
  const admin = await requireAdminPermission("communication.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const announcements = await prisma.announcement.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return NextResponse.json({ announcements });
}

export async function POST(req: NextRequest) {
  const admin = await requireAdminPermission("communication.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  try {
    const body = await req.json();
    const data = schema.parse(body);

    const activeUsers = await prisma.user.findMany({
      where: { role: "USER", isBlocked: false },
      select: { id: true, telegramChatId: true, telegramEnabled: true },
    });

    if ((data.channel === "IN_APP" || data.channel === "BOTH") && activeUsers.length > 0) {
      await prisma.notification.createMany({
        data: activeUsers.map((u) => ({
          userId: u.id,
          type: "ANNOUNCEMENT",
          title: data.title.trim(),
          message: data.message.trim(),
          link: "/mon-compte",
        })),
      });
    }

    if (data.channel === "TELEGRAM" || data.channel === "BOTH") {
      const tg = await getTelegramConfig();
      if (tg.enabled) {
        const tgUsers = activeUsers.filter((u) => u.telegramChatId && u.telegramEnabled);
        for (const u of tgUsers) {
          await sendTelegramMessage({
            chatId: u.telegramChatId!,
            userId: u.id,
            sentById: admin.id,
            message: `<b>${data.title.trim()}</b>\n\n${data.message.trim()}`,
          });
        }
      }
    }

    const announcement = await prisma.announcement.create({
      data: {
        title: data.title.trim(),
        message: data.message.trim(),
        channel: data.channel,
        sentById: admin.id,
        recipientCount: activeUsers.length,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: admin.id,
        action: "ANNOUNCEMENT_SENT",
        entity: "Announcement",
        entityId: announcement.id,
        details: {
          title: announcement.title,
          channel: announcement.channel,
          recipientCount: activeUsers.length,
        },
      },
    });

    return NextResponse.json({ success: true, announcement });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erreur";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
