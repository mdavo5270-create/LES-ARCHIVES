import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/auth";
import {
  categoryIdWhere,
  getAdminCategoryScope,
  templateCategoryWhere,
} from "@/lib/admin-scope";
import { getAdminHome } from "@/lib/admin-routes";
import { prisma } from "@/lib/prisma";

export default async function ContenuPanelHome() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/vault-9k4m7x2p8q3z/connexion");
  if (admin.adminRole !== "CONTENT_MANAGER" && admin.adminRole !== "SUPER_ADMIN") {
    redirect(getAdminHome(admin.adminRole));
  }

  const scope = await getAdminCategoryScope(admin);
  const tplWhere = templateCategoryWhere(scope);
  const catWhere = categoryIdWhere(scope);
  const docWhere = scope === null ? {} : { template: tplWhere };

  const [templates, categories, docs] = await Promise.all([
    prisma.template.count({ where: tplWhere }),
    prisma.category.count({ where: catWhere }),
    prisma.generatedDocument.count({ where: docWhere }),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-widest text-amber-600">
          Panel dédié · Contenu
        </p>
        <h1 className="text-2xl font-serif text-slate-900 mt-1">Espace contenu</h1>
        <p className="text-xs text-slate-500 mt-1">
          Templates, catégories et documents générés uniquement. Pas d&apos;accès finance,
          ni aux comptes administrateurs.
        </p>
      </div>

      <div className="grid sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <p className="text-xs text-slate-500">Templates</p>
          <p className="text-2xl font-bold mt-1">{templates}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <p className="text-xs text-slate-500">Catégories</p>
          <p className="text-2xl font-bold mt-1">{categories}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <p className="text-xs text-slate-500">PDF générés</p>
          <p className="text-2xl font-bold mt-1">{docs}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Link
          href="/vault-9k4m7x2p8q3z/templates"
          className="px-3 py-2 rounded-lg bg-slate-900 text-white text-xs"
        >
          Templates
        </Link>
        <Link
          href="/vault-9k4m7x2p8q3z/categories"
          className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
        >
          Catégories
        </Link>
        <Link
          href="/vault-9k4m7x2p8q3z/documents"
          className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
        >
          Documents
        </Link>
      </div>
    </div>
  );
}
