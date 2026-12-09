import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import { getAdminCategoryScope, templateCategoryWhere } from "@/lib/admin-scope";
import { getAdminHome } from "@/lib/admin-routes";
import { prisma } from "@/lib/prisma";
import { TemplateRowActions } from "./TemplateRowActions";

export default async function AdminTemplatesPage() {
  const admin = await requireAdminPermission("templates.view");
  if (!admin) redirect(getAdminHome(null));

  const scope = await getAdminCategoryScope(admin);
  const templates = await prisma.template.findMany({
    where: templateCategoryWhere(scope),
    include: {
      category: true,
      _count: { select: { purchases: true, documents: true } },
    },
    orderBy: [{ order: "asc" }, { name: "asc" }],
  });

  const scoped = scope !== null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-2xl font-serif text-slate-900">
            Bibliothèque de templates ({templates.length})
          </h1>
          {scoped && (
            <p className="text-xs text-amber-700 mt-1">
              {scope.length === 0
                ? "Périmètre limité : aucune catégorie assignée — contacte un Super Admin."
                : `Périmètre limité : ${scope.length} catégorie(s) autorisée(s).`}
            </p>
          )}
        </div>
        <Link
          href="/vault-9k4m7x2p8q3z/templates/nouveau"
          className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
        >
          + Nouveau template
        </Link>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left border-b bg-slate-50 text-slate-600">
              <th className="p-3">Nom</th>
              <th className="p-3">Catégorie</th>
              <th className="p-3">Temp. (24h)</th>
              <th className="p-3">Définitif</th>
              <th className="p-3">Statut</th>
              <th className="p-3">Achats / PDF</th>
              <th className="p-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {templates.map((t) => (
              <tr key={t.id} className="border-b border-slate-100">
                <td className="p-3">
                  <div className="font-medium">{t.name}</div>
                  <div className="text-xs text-slate-500 font-mono">{t.slug}</div>
                </td>
                <td className="p-3">{t.category.name}</td>
                <td className="p-3">{t.temporaryPrice} cr.</td>
                <td className="p-3">{t.permanentPrice} cr.</td>
                <td className="p-3 space-x-1">
                  <span
                    className={`text-xs px-2 py-0.5 rounded font-medium ${
                      t.isPublished
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {t.isPublished ? "Publié" : "Désactivé"}
                  </span>
                </td>
                <td className="p-3 text-xs text-slate-600">
                  {t._count.purchases} achat(s) · {t._count.documents} PDF
                </td>
                <td className="p-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                      href={`/vault-9k4m7x2p8q3z/templates/${t.id}`}
                      className="px-2.5 py-1 rounded bg-slate-900 text-white text-xs hover:bg-slate-800"
                    >
                      Éditer
                    </Link>
                    <TemplateRowActions
                      templateId={t.id}
                      isPublished={t.isPublished}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
