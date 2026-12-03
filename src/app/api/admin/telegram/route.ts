import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  getTelegramConfig,
  maskToken,
  saveTelegramConfig,
  sendTelegramMessage,
} from "@/lib/telegram";

const configSchema = z.object({
  action: z.literal("SAVE_CONFIG"),
  botToken: z.string().optional(),
  botUsername: z.string().max(100).optional(),
  enabled: z.boolean(),
  autoNotifyRecharge: z.boolean(),
  autoNotifyPurchase: z.boolean(),
  autoNotifySupport: z.boolean(),
});

const sendSchema = z.object({
  action: z.literal("SEND_USER_MESSAGE"),
  userId: z.string(),
  message: z.string().min(1).max(2000),
});

const toggleUserSchema = z.object({
  action: z.literal("TOGGLE_USER_TELEGRAM"),
  userId: z.string(),
  telegramEnabled: z.boolean(),
  telegramChatId: z.string().max(100).optional(),
});

export async function GET() {
  const admin = await requireAdminPermission("communication.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const [cfg, logs, linkedUsers] = await Promise.all([
    getTelegramConfig(),
    prisma.telegramLog.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
    prisma.user.findMany({
      where: { OR: [{ telegramChatId: { not: null } }, { role: "USER" }] },
      select: {
        id: true,
        identifier: true,
        firstName: true,
        lastName: true,
        phone: true,
        telegramChatId: true,
        telegramEnabled: true,
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);

  return NextResponse.json({
    config: {
      hasToken: Boolean(cfg.botToken),
      maskedToken: maskToken(cfg.botToken),
      botUsername: cfg.botUsername,
      enabled: cfg.enabled,
      autoNotifyRecharge: cfg.autoNotifyRecharge,
      autoNotifyPurchase: cfg.autoNotifyPurchase,
      autoNotifySupport: cfg.autoNotifySupport,
    },
    logs,
    linkedUsers,
  });
}

export async function POST(req: NextRequest) {
  const admin = await requireAdminPermission("communication.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  try {
    const body = await req.json();

    if (body.action === "SAVE_CONFIG") {
      const data = configSchema.parse(body);
      const current = await getTelegramConfig();
      const nextToken =
        data.botToken && data.botToken.trim() && !data.botToken.includes("••••")
          ? data.botToken.trim()
          : current.botToken;

      await saveTelegramConfig({
        botToken: nextToken,
        botUsername: data.botUsername?.trim() || current.botUsername,
        enabled: data.enabled,
        autoNotifyRecharge: data.autoNotifyRecharge,
        autoNotifyPurchase: data.autoNotifyPurchase,
        autoNotifySupport: data.autoNotifySupport,
      });

      await prisma.auditLog.create({
        data: {
          userId: admin.id,
          action: "TELEGRAM_CONFIG_UPDATED",
          entity: "Setting",
          details: { enabled: data.enabled, botUsername: data.botUsername },
        },
      });

      return NextResponse.json({ success: true });
    }

    if (body.action === "TOGGLE_USER_TELEGRAM") {
      const data = toggleUserSchema.parse(body);
      await prisma.user.update({
        where: { id: data.userId },
        data: {
          telegramEnabled: data.telegramEnabled,
          ...(data.telegramChatId !== undefined
            ? { telegramChatId: data.telegramChatId.trim() || null }
            : {}),
        },
      });
      return NextResponse.json({ success: true });
    }

    if (body.action === "SEND_USER_MESSAGE") {
      const data = sendSchema.parse(body);
      const target = await prisma.user.findUnique({ where: { id: data.userId } });
      if (!target || !target.telegramChatId) {
        return NextResponse.json(
          { error: "Cet utilisateur n'a pas de Chat ID Telegram associé." },
          { status: 400 }
        );
      }
      if (!target.telegramEnabled) {
        return NextResponse.json(
          { error: "Les notifications Telegram sont désactivées pour cet utilisateur." },
          { status: 400 }
        );
      }

      const res = await sendTelegramMessage({
        chatId: target.telegramChatId,
        userId: target.id,
        sentById: admin.id,
        message: data.message,
      });

      if (!res.ok) {
        return NextResponse.json({ error: res.error || "Échec d'envoi" }, { status: 400 });
      }
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: "Action inconnue" }, { status: 400 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erreur";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
