import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import { getAdminCategoryScope, templateCategoryWhere } from "@/lib/admin-scope";
import { getAdminHome } from "@/lib/admin-routes";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/utils";
import { DocumentFlagClient } from "./DocumentFlagClient";

export default async function AdminDocumentsPage() {
  const admin = await requireAdminPermission("documents.view");
  if (!admin) redirect(getAdminHome(null));

  const scope = await getAdminCategoryScope(admin);
  const catFilter = templateCategoryWhere(scope);
  const docWhere = scope === null ? {} : { template: catFilter };

  const [documents, totalDocs, flaggedDocs] = await Promise.all([
    prisma.generatedDocument.findMany({
      where: docWhere,
      include: {
        user: { select: { id: true, identifier: true, firstName: true, lastName: true } },
        template: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    prisma.generatedDocument.count({ where: docWhere }),
    prisma.generatedDocument.count({
      where: { ...docWhere, status: "FLAGGED" },
    }),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-serif text-slate-900">Documents générés</h1>
          <p className="text-xs text-slate-500">
            Confidentialité respectée : le contenu des PDF personnels n&apos;est pas exposé aux administrateurs.
          </p>
        </div>
        <div className="flex gap-3 text-xs">
          <span className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 font-medium">
            Total : {totalDocs} PDF
          </span>
          <span className="px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 font-medium">
            Signalés : {flaggedDocs}
          </span>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left border-b bg-slate-50 text-slate-600">
              <th className="p-3">ID Document</th>
              <th className="p-3">Date</th>
              <th className="p-3">Template utilisé</th>
              <th className="p-3">Utilisateur</th>
              <th className="p-3">Référence fichier</th>
              <th className="p-3">Statut</th>
              <th className="p-3">Modération</th>
            </tr>
          </thead>
          <tbody>
            {documents.map((d) => (
              <tr key={d.id} className="border-b border-slate-100">
                <td className="p-3 font-mono text-xs">{d.id.slice(0, 12)}...</td>
                <td className="p-3 whitespace-nowrap text-xs">{formatDate(d.createdAt)}</td>
                <td className="p-3 font-medium">{d.template.name}</td>
                <td className="p-3">
                  <Link href={`/vault-9k4m7x2p8q3z/utilisateurs/${d.user.id}`} className="hover:underline">
                    <span className="font-mono text-xs">{d.user.identifier}</span> —{" "}
                    {d.user.firstName} {d.user.lastName}
                  </Link>
                </td>
                <td className="p-3 font-mono text-xs text-slate-500">{d.pdfKey}</td>
                <td className="p-3">
                  <span
                    className={`text-xs px-2 py-0.5 rounded font-medium ${
                      d.status === "FLAGGED"
                        ? "bg-red-100 text-red-800"
                        : d.status === "ARCHIVED"
                        ? "bg-slate-100 text-slate-600"
                        : "bg-emerald-100 text-emerald-800"
                    }`}
                  >
                    {d.status}
                  </span>
                  {d.flagReason && (
                    <p className="text-xs text-red-600 mt-1">{d.flagReason}</p>
                  )}
                </td>
                <td className="p-3">
                  <DocumentFlagClient documentId={d.id} currentStatus={d.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {documents.length === 0 && (
          <p className="p-6 text-center text-slate-400">Aucun document généré.</p>
        )}
      </div>
    </div>
  );
}
