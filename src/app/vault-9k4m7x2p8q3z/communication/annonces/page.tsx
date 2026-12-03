import { redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AnnoncesClient } from "./AnnoncesClient";

export default async function AdminAnnoncesPage() {
  const admin = await requireAdminPermission("communication.manage");
  if (!admin) redirect("/vault-9k4m7x2p8q3z");

  const announcements = await prisma.announcement.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-serif text-slate-900">Annonces &amp; Notifications</h1>
      <AnnoncesClient
        initial={announcements.map((a) => ({
          ...a,
          createdAt: a.createdAt.toISOString(),
        }))}
      />
    </div>
  );
}
