import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/utils";

export default async function MesTemplatesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion");

  const now = new Date();
  const purchases = await prisma.purchase.findMany({
    where: { userId: user.id },
    include: {
      template: {
        select: {
          id: true,
          name: true,
          slug: true,
          imageUrl: true,
          isPublished: true,
          category: { select: { name: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const activePurchases = purchases.filter(
    (p) =>
      p.isActive &&
      (p.type === "PERMANENT" ||
        (p.maxGenerations !== null
          ? p.usedGenerations < p.maxGenerations
          : Boolean(p.expiresAt && p.expiresAt > now)))
  );
  const expiredPurchases = purchases.filter(
    (p) =>
      p.type === "TEMPORARY" &&
      (!p.isActive ||
        (p.maxGenerations !== null
          ? p.usedGenerations >= p.maxGenerations
          : !p.expiresAt || p.expiresAt <= now))
  );

  return (
    <div className="max-w-4xl mx-auto px-4 py-10">
      <Link href="/mon-compte" className="btn-back mb-4">
        ← Mon compte
      </Link>
      <h1 className="text-2xl font-serif mb-6">Mes templates</h1>

      {activePurchases.length === 0 ? (
        <div className="card p-8 text-center mb-8">
          <p className="text-archive-500 mb-4">
            Vous n&apos;avez aucun template actif pour le moment.
          </p>
          <Link href="/templates" className="btn-primary">
            Explorer le catalogue
          </Link>
        </div>
      ) : (
        <div className="space-y-3 mb-10">
          {activePurchases.map((p) => (
            <div key={p.id} className="card p-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs text-archive-500">{p.template.category.name}</p>
                <p className="font-medium">{p.template.name}</p>
                <p className="text-sm text-archive-500">
                  {p.type === "PERMANENT" ? (
                    <span className="text-green-700 font-medium">Accès définitif (illimité)</span>
                  ) : p.maxGenerations !== null ? (
                    <span className="text-amber-700">
                      Pack générations — {p.maxGenerations - p.usedGenerations} restante(s) sur {p.maxGenerations}
                    </span>
                  ) : (
                    <span className="text-amber-700">
                      Accès temporaire — expire le {formatDate(p.expiresAt!)}
                    </span>
                  )}
                </p>
              </div>
              {p.template.isPublished ? (
                <Link
                  href={`/editeur/${p.template.slug}`}
                  className="btn-primary text-sm py-1.5 px-3 shrink-0"
                >
                  Ouvrir l&apos;éditeur
                </Link>
              ) : (
                <span className="text-xs text-archive-400">Indisponible</span>
              )}
            </div>
          ))}
        </div>
      )}

      {expiredPurchases.length > 0 && (
        <div>
          <h2 className="text-lg font-serif mb-3 text-archive-700">
            Accès temporaires expirés
          </h2>
          <div className="space-y-2">
            {expiredPurchases.map((p) => (
              <div
                key={p.id}
                className="card p-4 flex items-center justify-between gap-4 bg-archive-50/70"
              >
                <div>
                  <p className="font-medium text-archive-700">{p.template.name}</p>
                  <p className="text-xs text-archive-500">
                    {p.maxGenerations !== null
                      ? `Pack épuisé (${p.usedGenerations}/${p.maxGenerations} générations utilisées)`
                      : `Expiré ${p.expiresAt ? `le ${formatDate(p.expiresAt)}` : ""}`}
                  </p>
                </div>
                <Link
                  href={`/templates/${p.template.slug}`}
                  className="btn-secondary text-xs py-1.5 px-3 shrink-0"
                >
                  Renouveler l&apos;accès
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
