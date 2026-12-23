import { redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getVipCredentialsStore } from "@/lib/vip-credentials";
import { VipSitesClient } from "./VipSitesClient";

export const dynamic = "force-dynamic";

export default async function VipSitesPage() {
  const admin = await requireAdminPermission("vip.manage");
  if (!admin) redirect("/vault-9k4m7x2p8q3z");

  const creds = await getVipCredentialsStore();
  const sites = await prisma.vipSite.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      users: {
        select: {
          id: true,
          identifier: true,
          firstName: true,
          lastName: true,
          isBlocked: true,
          lastLoginAt: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-serif text-slate-900">Sites VIP</h1>
        <p className="text-sm text-slate-600 mt-1 max-w-2xl">
          Saisissez prénom et nom du client : un espace à son nom est créé avec le lien et les
          identifiants. Les mots de passe restent visibles ici pour vous.
        </p>
      </div>
      <VipSitesClient
        initial={sites.map((s) => ({
          id: s.id,
          name: s.name,
          slug: s.slug,
          isActive: s.isActive,
          userCount: s.users.length,
          urlPath: `/v/${s.slug}`,
          absoluteUrl: `https://les-archives.vercel.app/v/${s.slug}`,
          accounts: s.users.map((u) => ({
            id: u.id,
            identifier: u.identifier,
            firstName: u.firstName,
            lastName: u.lastName,
            isBlocked: u.isBlocked,
            lastLoginAt: u.lastLoginAt?.toISOString() || null,
            password: creds[u.id]?.password || null,
          })),
        }))}
      />
    </div>
  );
}
