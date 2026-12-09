import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import { categoryIdWhere, getAdminCategoryScope } from "@/lib/admin-scope";
import { getAdminHome } from "@/lib/admin-routes";
import { prisma } from "@/lib/prisma";
import { TemplateForm } from "../TemplateForm";

export default async function AdminNewTemplatePage() {
  const admin = await requireAdminPermission("templates.manage");
  if (!admin) redirect(getAdminHome(null));

  const scope = await getAdminCategoryScope(admin);
  const categories = await prisma.category.findMany({
    where: categoryIdWhere(scope),
    orderBy: [{ order: "asc" }, { name: "asc" }],
    select: { id: true, name: true },
  });

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <Link href="/vault-9k4m7x2p8q3z/templates" className="btn-back">
        ← Retour aux templates
      </Link>
      <h1 className="text-2xl font-serif mt-2 mb-6">Nouveau template</h1>
      {categories.length === 0 ? (
        <div className="card p-6">
          <p className="text-sm text-archive-600 mb-3">
            Créez d&apos;abord une catégorie avant d&apos;ajouter un template.
          </p>
          <Link href="/vault-9k4m7x2p8q3z/categories" className="btn-primary text-sm">
            Gérer les catégories
          </Link>
        </div>
      ) : (
        <TemplateForm categories={categories} />
      )}
    </div>
  );
}
