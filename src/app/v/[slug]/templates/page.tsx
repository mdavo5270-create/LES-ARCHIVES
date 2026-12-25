import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { FileText, ArrowRight } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getActiveVipSiteBySlug, vipTemplateThumb } from "@/lib/vip";
import { VipHeader } from "@/components/VipHeader";

export const dynamic = "force-dynamic";

export default async function VipTemplatesPage({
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

  const templates = await prisma.template.findMany({
    where: { isPublished: true, isVisible: true },
    orderBy: { name: "asc" },
    include: { category: { select: { name: true } } },
  });

  return (
    <div className="min-h-screen bg-archive-50">
      <VipHeader
        siteName={site.name}
        slug={site.slug}
        identifier={user.identifier}
        firstName={user.firstName}
      />
      <main className="max-w-6xl mx-auto px-4 py-8">
        <div className="mb-6">
          <h2 className="text-lg font-serif text-archive-950">Vos documents</h2>
          <p className="text-sm text-archive-700 mt-1">
            Appuyez sur <strong>Ouvrir et générer</strong> pour personnaliser et créer un PDF —
            inclus, sans crédit.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {templates.map((t) => {
            const thumb = vipTemplateThumb({
              imageUrl: t.imageUrl,
              slug: t.slug,
              layout: t.layout,
            });
            return (
              <article
                key={t.id}
                className="card overflow-hidden flex flex-col border-2 border-archive-200 hover:border-gold-500 transition-colors shadow-sm bg-white"
              >
                <div className="relative h-40 bg-white flex items-center justify-center border-b border-archive-100 p-3">
                  {thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={thumb}
                      alt=""
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <FileText className="w-12 h-12 text-archive-300" aria-hidden />
                  )}
                  <span className="absolute top-2 right-2 text-[10px] font-semibold uppercase tracking-wide bg-emerald-600 text-white px-2 py-1 rounded-full">
                    Gratuit
                  </span>
                </div>
                <div className="p-4 flex flex-col flex-1 gap-3">
                  <div>
                    <p className="text-xs text-archive-500 mb-1">{t.category?.name}</p>
                    <h3 className="font-medium text-archive-950 leading-snug">{t.name}</h3>
                  </div>
                  <Link
                    href={`/editeur/${t.slug}?vip=${site.slug}`}
                    className="mt-auto inline-flex items-center justify-center gap-2 w-full rounded-xl bg-archive-950 text-white text-sm font-semibold py-3 px-4 hover:bg-archive-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 min-h-[44px]"
                  >
                    Ouvrir et générer
                    <ArrowRight className="w-4 h-4" aria-hidden />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
        {templates.length === 0 && (
          <p className="text-sm text-archive-500">Aucun modèle publié pour le moment.</p>
        )}
      </main>
    </div>
  );
}
