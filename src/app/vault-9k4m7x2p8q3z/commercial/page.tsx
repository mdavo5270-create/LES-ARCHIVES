import { redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatCredits } from "@/lib/utils";

export default async function AdminCommercialStatsPage() {
  const admin = await requireAdminPermission("commercial.view");
  if (!admin) redirect("/vault-9k4m7x2p8q3z");

  const [tempAgg, permAgg, byTemplate] = await Promise.all([
    prisma.purchase.aggregate({
      where: { type: "TEMPORARY" },
      _count: { id: true },
      _sum: { creditsSpent: true },
    }),
    prisma.purchase.aggregate({
      where: { type: "PERMANENT" },
      _count: { id: true },
      _sum: { creditsSpent: true },
    }),
    prisma.purchase.groupBy({
      by: ["templateId"],
      _count: { id: true },
      _sum: { creditsSpent: true },
      orderBy: { _count: { id: "desc" } },
      take: 20,
    }),
  ]);

  const templates = await prisma.template.findMany({
    where: { id: { in: byTemplate.map((b) => b.templateId) } },
    include: { category: { select: { name: true } } },
  });
  const tplMap = new Map(templates.map((t) => [t.id, t]));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-serif text-slate-900">Statistiques commerciales</h1>

      <div className="grid sm:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <p className="text-xs text-slate-500">Achats temporaires (24h)</p>
          <p className="text-2xl font-bold mt-1">{tempAgg._count.id} achats</p>
          <p className="text-xs text-slate-500 mt-1">
            Volume : {formatCredits(tempAgg._sum.creditsSpent || 0)}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <p className="text-xs text-slate-500">Achats définitifs</p>
          <p className="text-2xl font-bold mt-1">{permAgg._count.id} licences</p>
          <p className="text-xs text-slate-500 mt-1">
            Volume : {formatCredits(permAgg._sum.creditsSpent || 0)}
          </p>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-sm">
        <div className="p-4 border-b border-slate-100">
          <h2 className="font-semibold text-sm text-slate-800">Templates les plus populaires</h2>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left border-b bg-slate-50 text-slate-600">
              <th className="p-3">Template</th>
              <th className="p-3">Catégorie</th>
              <th className="p-3 text-right">Nombre de ventes</th>
              <th className="p-3 text-right">Crédits générés</th>
            </tr>
          </thead>
          <tbody>
            {byTemplate.map((row) => {
              const t = tplMap.get(row.templateId);
              return (
                <tr key={row.templateId} className="border-b border-slate-100">
                  <td className="p-3 font-medium">{t?.name || row.templateId}</td>
                  <td className="p-3 text-slate-500">{t?.category.name || "—"}</td>
                  <td className="p-3 text-right font-semibold">{row._count.id}</td>
                  <td className="p-3 text-right">{formatCredits(row._sum.creditsSpent || 0)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
