import { redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import { getAdminCategoryScopesMap } from "@/lib/admin-scope";
import { getAdminHome } from "@/lib/admin-routes";
import { prisma } from "@/lib/prisma";
import { ADMIN_ROLE_LABELS, ROLE_DEFAULT_PERMISSIONS } from "@/lib/permissions";
import { AdminsClient } from "./AdminsClient";

export default async function AdminAdministrateursPage() {
  const admin = await requireAdminPermission("admins.manage");
  if (!admin) redirect(getAdminHome(null));

  const [admins, categories] = await Promise.all([
    prisma.user.findMany({
      where: { role: "ADMIN" },
      select: {
        id: true,
        identifier: true,
        firstName: true,
        lastName: true,
        phone: true,
        adminRole: true,
        twoFactorEnabled: true,
        isBlocked: true,
        lastLoginAt: true,
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.category.findMany({
      select: { id: true, name: true },
      orderBy: [{ order: "asc" }, { name: "asc" }],
    }),
  ]);

  const scopes = await getAdminCategoryScopesMap(admins.map((a) => a.id));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-serif text-slate-900">
          Administrateurs &amp; Niveaux d&apos;accès
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Contrôle RBAC des équipes. Pour un Gestionnaire de contenu, assigne les
          catégories qu&apos;il a le droit de voir et modifier.
        </p>
      </div>

      <AdminsClient
        admins={admins.map((a) => ({
          ...a,
          lastLoginAt: a.lastLoginAt ? a.lastLoginAt.toISOString() : null,
          categoryIds: scopes[a.id] || [],
        }))}
        categories={categories}
        isSuperAdmin={admin.adminRole === "SUPER_ADMIN"}
        currentAdminId={admin.id}
      />

      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <h2 className="font-semibold text-base text-slate-900 mb-4">
          Matrice des permissions par rôle
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          {Object.entries(ROLE_DEFAULT_PERMISSIONS).map(([role, perms]) => (
            <div key={role} className="border border-slate-200 rounded-lg p-3">
              <p className="font-semibold text-slate-900 mb-2">
                {ADMIN_ROLE_LABELS[role as keyof typeof ADMIN_ROLE_LABELS]}
              </p>
              <div className="flex flex-wrap gap-1">
                {perms.map((p) => (
                  <span
                    key={p}
                    className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px]"
                  >
                    {p}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
