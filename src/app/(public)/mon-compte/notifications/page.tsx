import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ensureExpiringAccessNotifications } from "@/lib/notifications";
import { NotificationsClient } from "./NotificationsClient";

export default async function NotificationsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion");

  await ensureExpiringAccessNotifications(user.id);

  const notifications = await prisma.notification.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 60,
  });

  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      <Link href="/mon-compte" className="text-sm text-archive-500 underline mb-4 inline-block">
        ← Mon compte
      </Link>
      <h1 className="text-2xl font-serif mb-6">Mes notifications</h1>
      <NotificationsClient
        initialNotifications={notifications.map((n) => ({
          ...n,
          createdAt: n.createdAt.toISOString(),
        }))}
      />
    </div>
  );
}
