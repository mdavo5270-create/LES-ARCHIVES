import { redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { VipSitesClient } from "./VipSitesClient";

export const dynamic = "force-dynamic";

export default async function VipSitesPage() {
  const admin = await requireAdminPermission("vip.manage");
  if (!admin) redirect("/vault-9k4m7x2p8q3z");

  const sites = await prisma.vipSite.findMany({
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { users: true } } },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-serif text-slate-900">Sites VIP</h1>
        <p className="text-sm text-slate-600 mt-1 max-w-2xl">
          Espaces nominatifs à URL fixe. Les clients se connectent avec un identifiant fourni par
          vous — pas d&apos;inscription, pas de paiement, catalogue entier gratuit.
        </p>
      </div>
      <VipSitesClient
        initial={sites.map((s) => ({
          id: s.id,
          name: s.name,
          slug: s.slug,
          isActive: s.isActive,
          userCount: s._count.users,
          urlPath: `/v/${s.slug}`,
        }))}
      />
    </div>
  );
}
