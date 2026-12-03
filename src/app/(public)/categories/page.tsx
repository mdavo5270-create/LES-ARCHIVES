import Link from "next/link";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function CategoriesPage() {
  const categories = await prisma.category.findMany({
    where: { isActive: true },
    include: {
      _count: {
        select: { templates: { where: { isPublished: true, isVisible: true } } },
      },
    },
    orderBy: { order: "asc" },
  });

  return (
    <div className="max-w-4xl mx-auto px-4 py-12">
      <h1 className="text-3xl font-serif mb-2 text-center">Catégories</h1>
      <p className="text-center text-archive-600 mb-10">
        Parcourez les documents par type.
      </p>

      <div className="grid sm:grid-cols-2 gap-4">
        {categories.map((c) => (
          <Link
            key={c.id}
            href={`/templates?category=${c.slug}`}
            className="card p-6 hover:shadow-md transition"
          >
            <h2 className="text-xl font-semibold mb-1">{c.name}</h2>
            {c.description && (
              <p className="text-sm text-archive-500 mb-3">{c.description}</p>
            )}
            <p className="text-sm text-archive-600">
              {c._count.templates} template{c._count.templates !== 1 ? "s" : ""}
            </p>
          </Link>
        ))}
        {categories.length === 0 && (
          <p className="col-span-2 text-center text-archive-500">
            Aucune catégorie. Lancez le seed.
          </p>
        )}
      </div>
    </div>
  );
}
