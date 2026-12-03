import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { FavoriteButton } from "@/components/FavoriteButton";

export default async function MesFavorisPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion");

  const favorites = await prisma.favorite.findMany({
    where: { userId: user.id },
    include: {
      template: {
        include: { category: { select: { name: true } } },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const visibleFavorites = favorites.filter(
    (f) => f.template.isPublished && f.template.isVisible
  );

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <Link href="/mon-compte" className="text-sm text-archive-500 underline mb-4 inline-block">
        ← Mon compte
      </Link>
      <h1 className="text-2xl font-serif mb-6">Mes templates favoris</h1>

      {visibleFavorites.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="text-archive-500 mb-4">
            Vous n&apos;avez pas encore ajouté de template à vos favoris.
          </p>
          <Link href="/templates" className="btn-primary">
            Explorer le catalogue
          </Link>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {visibleFavorites.map(({ template: t }) => (
            <div key={t.id} className="card overflow-hidden flex flex-col">
              <Link href={`/templates/${t.slug}`} className="block flex-1">
                <div className="h-36 bg-archive-100 flex items-center justify-center">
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
                  <h2 className="font-semibold">{t.name}</h2>
                  <div className="mt-2 flex gap-3 text-xs text-archive-600">
                    <span>24h : {t.temporaryPrice} cr.</span>
                    <span>Définitif : {t.permanentPrice} cr.</span>
                  </div>
                </div>
              </Link>
              <div className="px-4 pb-4 flex items-center justify-between gap-2">
                <Link href={`/templates/${t.slug}`} className="btn-secondary text-xs py-1.5 px-3">
                  Consulter
                </Link>
                <FavoriteButton templateId={t.id} initialFavorite={true} compact />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
