import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/utils";

export default async function MesDocumentsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion");

  const now = new Date();
  const [documents, activePurchases] = await Promise.all([
    prisma.generatedDocument.findMany({
      where: { userId: user.id },
      include: { template: { select: { id: true, name: true, slug: true, isPublished: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.purchase.findMany({
      where: {
        userId: user.id,
        isActive: true,
      },
      select: {
        templateId: true,
        type: true,
        expiresAt: true,
        maxGenerations: true,
        usedGenerations: true,
      },
    }),
  ]);

  const accessibleIds = new Set(
    activePurchases
      .filter(
        (p) =>
          p.type === "PERMANENT" ||
          (p.maxGenerations !== null
            ? p.usedGenerations < p.maxGenerations
            : Boolean(p.expiresAt && p.expiresAt > now))
      )
      .map((p) => p.templateId)
  );

  return (
    <div className="max-w-4xl mx-auto px-4 py-10">
      <Link href="/mon-compte" className="btn-back mb-4">
        ← Mon compte
      </Link>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-6">
        <h1 className="text-2xl font-serif">Mes documents générés</h1>
        <p className="text-xs text-archive-500">
          Les PDF générés restent téléchargeables à vie sans frais supplémentaires.
        </p>
      </div>

      {documents.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="text-archive-500 mb-4">Aucun document généré pour le moment.</p>
          <Link href="/templates" className="btn-primary">
            Parcourir les templates
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {documents.map((d) => {
            const canEdit = d.template.isPublished && accessibleIds.has(d.templateId);
            return (
              <div
                key={d.id}
                className="card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <p className="font-medium">{d.title}</p>
                  <p className="text-sm text-archive-500">
                    {d.template.name} · {formatDate(d.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {canEdit && (
                    <Link
                      href={`/editeur/${d.template.slug}?docId=${d.id}`}
                      className="btn-secondary text-xs py-1.5 px-3"
                    >
                      Dupliquer / Modifier
                    </Link>
                  )}
                  <a
                    href={`/api/documents/${d.id}/download`}
                    className="btn-primary text-xs py-1.5 px-3"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Télécharger PDF
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
