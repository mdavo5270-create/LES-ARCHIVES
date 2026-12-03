import { redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getTelegramConfig, maskToken } from "@/lib/telegram";
import { TelegramClient } from "./TelegramClient";

export default async function AdminTelegramPage() {
  const admin = await requireAdminPermission("communication.manage");
  if (!admin) redirect("/vault-9k4m7x2p8q3z");

  const [cfg, users, logs] = await Promise.all([
    getTelegramConfig(),
    prisma.user.findMany({
      where: { role: "USER" },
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
    prisma.telegramLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-serif text-slate-900">Gestion des notifications Telegram</h1>
      <TelegramClient
        initialConfig={{
          hasToken: Boolean(cfg.botToken),
          maskedToken: maskToken(cfg.botToken),
          botUsername: cfg.botUsername,
          enabled: cfg.enabled,
          autoNotifyRecharge: cfg.autoNotifyRecharge,
          autoNotifyPurchase: cfg.autoNotifyPurchase,
          autoNotifySupport: cfg.autoNotifySupport,
        }}
        users={users}
        logs={logs.map((l) => ({ ...l, createdAt: l.createdAt.toISOString() }))}
      />
    </div>
  );
}
