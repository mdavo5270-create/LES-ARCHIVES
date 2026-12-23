import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getActiveVipSiteBySlug } from "@/lib/vip";
import { VipLogoutButton } from "../VipLogoutButton";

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
      <header className="bg-archive-950 text-white px-4 py-4">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[10px] uppercase tracking-widest text-gold-400">Espace VIP</p>
            <h1 className="font-serif text-xl">{site.name}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm text-archive-200">
            <p>
              {user.firstName} · <span className="font-mono">{user.identifier}</span> · Accès libre
            </p>
<VipLogoutButton slug={site.slug} />
          </div>
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-4 py-8">
        <p className="text-sm text-archive-700 mb-6">
          Tous les documents sont inclus pour votre compte VIP. Ouvrez un modèle, personnalisez,
          générez le PDF — sans crédit ni achat.
        </p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {templates.map((t) => (
            <Link
              key={t.id}
              href={`/editeur/${t.slug}`}
              className="card p-5 hover:border-archive-400 transition-colors"
            >
              <p className="text-xs text-archive-500 mb-1">{t.category?.name}</p>
              <h2 className="font-medium text-archive-950">{t.name}</h2>
              <p className="text-xs text-emerald-700 mt-3 font-medium">Gratuit · accès VIP</p>
            </Link>
          ))}
        </div>
        {templates.length === 0 && (
          <p className="text-sm text-archive-500">Aucun modèle publié pour le moment.</p>
        )}
      </main>
    </div>
  );
}
