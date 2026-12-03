import Link from "next/link";
import { Search } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getCachedCategories } from "@/lib/catalog-cache";
import { FavoriteButton } from "@/components/FavoriteButton";

export const dynamic = "force-dynamic";

export default async function TemplatesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string }>;
}) {
  const params = await searchParams;
  const q = params.q?.trim() || "";
  const where: Record<string, unknown> = { isPublished: true, isVisible: true };

  if (params.category) {
    where.category = { slug: params.category };
  }
  if (q) {
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { description: { contains: q, mode: "insensitive" } },
      { keywords: { contains: q, mode: "insensitive" } },
      { category: { name: { contains: q, mode: "insensitive" } } },
    ];
  }

  const [templates, categories, user] = await Promise.all([
    prisma.template.findMany({
      where,
      include: { category: true },
      orderBy: [{ order: "asc" }, { name: "asc" }],
    }),
    getCachedCategories(),
    getCurrentUser(),
  ]);

  const favoriteIds = user
    ? new Set(
        (
          await prisma.favorite.findMany({
            where: { userId: user.id },
            select: { templateId: true },
          })
        ).map((f) => f.templateId)
      )
    : new Set<string>();

  return (
    <div className="max-w-6xl mx-auto px-4 py-10">
      <h1 className="text-3xl font-serif mb-2">Catalogue de templates</h1>
      <p className="text-archive-600 mb-6">
        Choisissez un document, achetez un accès temporaire (24h) ou définitif, puis
        personnalisez et générez vos PDF.
      </p>

      {/* Recherche intelligente */}
      <form action="/templates" method="GET" className="mb-6 flex flex-col sm:flex-row gap-2">
        {params.category && (
          <input type="hidden" name="category" value={params.category} />
        )}
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-archive-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            name="q"
            defaultValue={q}
            placeholder="Rechercher un document (ex: quittance, location, attestation, facture...)"
            className="input pl-10"
          />
        </div>
        <button type="submit" className="btn-primary px-6">
          Rechercher
        </button>
        {(q || params.category) && (
          <Link href="/templates" className="btn-secondary text-center">
            Réinitialiser
          </Link>
        )}
      </form>

      {/* Filtres catégories */}
      <div className="flex flex-wrap gap-2 mb-8">
        <Link
          href={q ? `/templates?q=${encodeURIComponent(q)}` : "/templates"}
          className={`px-3 py-1.5 rounded-full text-sm ${
            !params.category
              ? "bg-archive-800 text-white"
              : "bg-archive-100 text-archive-700 hover:bg-archive-200"
          }`}
        >
          Tous
        </Link>
        {categories.map((c) => (
          <Link
            key={c.id}
            href={`/templates?category=${c.slug}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
            className={`px-3 py-1.5 rounded-full text-sm ${
              params.category === c.slug
                ? "bg-archive-800 text-white"
                : "bg-archive-100 text-archive-700 hover:bg-archive-200"
            }`}
          >
            {c.name}
          </Link>
        ))}
      </div>

      {templates.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="text-archive-500">Aucun template trouvé pour cette recherche.</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {templates.map((t) => (
            <div
              key={t.id}
              className="card overflow-hidden hover:shadow-md transition group flex flex-col"
            >
              <Link href={`/templates/${t.slug}`} className="block flex-1">
                <div className="h-40 bg-archive-100 flex items-center justify-center text-archive-400 relative">
                  {t.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={t.imageUrl}
                      alt={t.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-4xl">📄</span>
                  )}
                </div>
                <div className="p-4">
                  <p className="text-xs text-archive-500 mb-1">{t.category.name}</p>
                  <h3 className="font-semibold group-hover:text-archive-700">{t.name}</h3>
                  {t.description && (
                    <p className="text-xs text-archive-500 mt-1 line-clamp-2">
                      {t.description}
                    </p>
                  )}
                </div>
              </Link>
              <div className="px-4 pb-4 pt-2 border-t border-archive-100 flex items-center justify-between gap-2">
                <div className="flex flex-wrap gap-3 text-xs">
                  <span className="text-archive-600">
                    {t.temporaryMaxGenerations
                      ? `${t.temporaryMaxGenerations} gén. : `
                      : "24h : "}
                    <strong>{t.temporaryPrice}</strong> cr.
                  </span>
                  {t.pack2Price && t.pack2MaxGenerations && (
                    <span className="text-archive-600">
                      {t.pack2MaxGenerations} gén. : <strong>{t.pack2Price}</strong> cr.
                    </span>
                  )}
                  <span className="text-archive-900">
                    Déf. : <strong>{t.permanentPrice}</strong> cr.
                  </span>
                </div>
                {user && (
                  <FavoriteButton
                    templateId={t.id}
                    initialFavorite={favoriteIds.has(t.id)}
                    compact
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
