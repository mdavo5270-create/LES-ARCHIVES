import { NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const admin = await requireAdminPermission("backups.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const [
    users,
    categories,
    templates,
    purchases,
    recharges,
    transactions,
    packages,
    settings,
    assistanceRequests,
  ] = await Promise.all([
    prisma.user.findMany({
      select: {
        id: true,
        identifier: true,
        firstName: true,
        lastName: true,
        phone: true,
        role: true,
        adminRole: true,
        isBlocked: true,
        credits: true,
        totalRecharged: true,
        totalSpent: true,
        createdAt: true,
      },
    }),
    prisma.category.findMany(),
    prisma.template.findMany(),
    prisma.purchase.findMany(),
    prisma.recharge.findMany(),
    prisma.transaction.findMany(),
    prisma.creditPackage.findMany(),
    prisma.setting.findMany({
      // Ne jamais exporter : tokens/secrets, états de conversation Telegram, jetons de liaison, secrets 2FA en attente.
      where: {
        AND: [
          { key: { not: "telegram_config" } },
          { NOT: { key: { startsWith: "tg_" } } },
          { NOT: { key: { startsWith: "2fa_pending:" } } },
        ],
      },
    }),
    prisma.assistanceRequest.findMany(),
  ]);

  await prisma.auditLog.create({
    data: {
      userId: admin.id,
      action: "BACKUP_EXPORTED",
      entity: "System",
      details: {
        users: users.length,
        templates: templates.length,
        transactions: transactions.length,
      },
    },
  });

  const snapshot = {
    exportedAt: new Date().toISOString(),
    exportedBy: admin.identifier,
    data: {
      users,
      categories,
      templates,
      purchases,
      recharges,
      transactions,
      packages,
      settings,
      assistanceRequests,
    },
  };

  return new NextResponse(JSON.stringify(snapshot, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="les-archives-backup-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
