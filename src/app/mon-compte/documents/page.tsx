import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/utils";

export default async function MesDocumentsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion");

  const documents = await prisma.generatedDocument.findMany({
    where: { userId: user.id },
    include: { template: { select: { name: true, slug: true } } },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="max-w-4xl mx-auto px-4 py-10">
      <Link href="/mon-compte" className="text-sm text-archive-500 underline mb-4 inline-block">
        ← Mon compte
      </Link>
      <h1 className="text-2xl font-serif mb-6">Mes documents</h1>

      {documents.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="text-archive-500">Aucun document généré pour le moment.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {documents.map((d) => (
            <div key={d.id} className="card p-4 flex items-center justify-between gap-4">
              <div>
                <p className="font-medium">{d.title}</p>
                <p className="text-sm text-archive-500">
                  {d.template.name} · {formatDate(d.createdAt)}
                </p>
              </div>
              <a
                href={`/api/documents/${d.id}/download`}
                className="btn-secondary text-sm py-1.5 px-3 shrink-0"
                target="_blank"
                rel="noopener noreferrer"
              >
                Télécharger
              </a>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
