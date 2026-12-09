import { redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import { categoryIdWhere, getAdminCategoryScope } from "@/lib/admin-scope";
import { getAdminHome } from "@/lib/admin-routes";
import { prisma } from "@/lib/prisma";
import { CategoriesClient } from "./CategoriesClient";

export default async function AdminCategoriesPage() {
  const admin = await requireAdminPermission("categories.manage");
  if (!admin) redirect(getAdminHome(null));

  const scope = await getAdminCategoryScope(admin);
  const categories = await prisma.category.findMany({
    where: categoryIdWhere(scope),
    include: { _count: { select: { templates: true } } },
    orderBy: [{ order: "asc" }, { name: "asc" }],
  });

  const restrictCreate = scope !== null;

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <h1 className="text-2xl font-serif mb-2">Catégories de documents</h1>
      {restrictCreate && (
        <p className="text-xs text-amber-700 mb-4">
          Accès limité aux catégories assignées
          {scope.length === 0
            ? " (aucune — contacte un Super Admin)."
            : ` (${categories.length}).`}{" "}
          Création / suppression réservée au Super Admin.
        </p>
      )}
      <CategoriesClient
        initialCategories={categories}
        restrictCreate={restrictCreate}
      />
    </div>
  );
}
