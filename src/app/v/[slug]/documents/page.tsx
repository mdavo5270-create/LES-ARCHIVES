import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/utils";
import { getActiveVipSiteBySlug } from "@/lib/vip";
import { VipHeader } from "@/components/VipHeader";

export const dynamic = "force-dynamic";

export default async function VipDocumentsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const site = await getActiveVipSiteBySlug(slug);
  if (!site) notFound();

  const user = await getCurrentUser();
  if (!user || user.vipSiteId !== site.id) {
    redirect(`/v/${site.slug}`);
  }

  const documents = await prisma.generatedDocument.findMany({
    where: { userId: user.id },
    include: { template: { select: { name: true, slug: true } } },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="min-h-screen bg-archive-50">
      <VipHeader
        siteName={site.name}
        slug={site.slug}
        identifier={user.identifier}
        firstName={user.firstName}
      />
      <main className="max-w-3xl mx-auto px-4 py-8">
        <h2 className="text-lg font-serif text-archive-950 mb-1">Documents générés</h2>
        <p className="text-sm text-archive-600 mb-6">
          Téléchargez vos PDF à tout moment. Pour en créer un nouveau, ouvrez un modèle.
        </p>

        {documents.length === 0 ? (
          <div className="card p-8 text-center">
            <p className="text-archive-500 mb-4">Aucun document généré pour le moment.</p>
            <Link href={`/v/${site.slug}/templates`} className="btn-primary inline-flex">
              Voir les modèles
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {documents.map((d) => (
              <div
                key={d.id}
                className="card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white"
              >
                <div>
                  <p className="font-medium text-archive-950">{d.title}</p>
                  <p className="text-sm text-archive-500">
                    {d.template.name} · {formatDate(d.createdAt)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <Link
                    href={`/editeur/${d.template.slug}?vip=${site.slug}`}
                    className="btn-secondary text-xs py-2 px-3"
                  >
                    Nouveau
                  </Link>
                  <a
                    href={`/api/documents/${d.id}/download`}
                    className="btn-primary text-xs py-2 px-3"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Télécharger PDF
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
