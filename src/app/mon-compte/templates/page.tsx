import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/utils";

export default async function MesTemplatesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion");

  const purchases = await prisma.purchase.findMany({
    where: {
      userId: user.id,
      isActive: true,
      OR: [
        { type: "PERMANENT" },
        { type: "TEMPORARY", expiresAt: { gt: new Date() } },
      ],
    },
    include: {
      template: {
        select: {
          id: true,
          name: true,
          slug: true,
          imageUrl: true,
          category: { select: { name: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="max-w-4xl mx-auto px-4 py-10">
      <Link href="/mon-compte" className="text-sm text-archive-500 underline mb-4 inline-block">
        ← Mon compte
      </Link>
      <h1 className="text-2xl font-serif mb-6">Mes templates</h1>

      {purchases.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="text-archive-500 mb-4">Vous n'avez encore acquis aucun template.</p>
          <Link href="/templates" className="btn-primary">
            Explorer le catalogue
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {purchases.map((p) => (
            <div key={p.id} className="card p-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs text-archive-500">{p.template.category.name}</p>
                <p className="font-medium">{p.template.name}</p>
                <p className="text-sm text-archive-500">
                  {p.type === "PERMANENT"
                    ? "Accès définitif"
                    : `Expire le ${formatDate(p.expiresAt!)}`}
                </p>
              </div>
              <Link
                href={`/editeur/${p.template.slug}`}
                className="btn-primary text-sm py-1.5 px-3 shrink-0"
              >
                Éditer
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
