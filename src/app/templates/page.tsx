import Link from "next/link";
import { prisma } from "@/lib/prisma";

export default async function TemplatesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string }>;
}) {
  const params = await searchParams;
  const where: any = { isPublished: true, isVisible: true };
  if (params.category) {
    where.category = { slug: params.category };
  }
  if (params.q) {
    where.OR = [
      { name: { contains: params.q, mode: "insensitive" } },
      { description: { contains: params.q, mode: "insensitive" } },
    ];
  }

  const [templates, categories] = await Promise.all([
    prisma.template.findMany({
      where,
      include: { category: true },
      orderBy: [{ order: "asc" }, { name: "asc" }],
    }),
    prisma.category.findMany({
      where: { isActive: true },
      orderBy: { order: "asc" },
    }),
  ]);

  return (
    <div className="max-w-6xl mx-auto px-4 py-10">
      <h1 className="text-3xl font-serif mb-2">Catalogue de templates</h1>
      <p className="text-archive-600 mb-8">
        Choisissez un document, achetez un accès temporaire (24h) ou définitif, puis
        personnalisez et générez vos PDF.
      </p>

      {/* Filtres */}
      <div className="flex flex-wrap gap-2 mb-8">
        <Link
          href="/templates"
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
            href={`/templates?category=${c.slug}`}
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
        <p className="text-archive-500">Aucun template trouvé.</p>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {templates.map((t) => (
            <Link
              key={t.id}
              href={`/templates/${t.slug}`}
              className="card overflow-hidden hover:shadow-md transition group"
            >
              <div className="h-40 bg-archive-100 flex items-center justify-center text-archive-400">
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
                <div className="mt-3 flex gap-3 text-sm">
                  <span className="text-archive-600">
                    24h : <strong>{t.temporaryPrice}</strong> cr.
                  </span>
                  <span className="text-archive-800">
                    Définitif : <strong>{t.permanentPrice}</strong> cr.
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
