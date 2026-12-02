import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export default async function AdminTemplatesPage() {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") redirect("/connexion");

  const templates = await prisma.template.findMany({
    include: { category: true },
    orderBy: [{ order: "asc" }, { name: "asc" }],
  });

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-serif">Templates</h1>
        <p className="text-sm text-archive-500">
          (Création/édition avancée à implémenter — utilisez Prisma Studio ou seed pour l'instant)
        </p>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left border-b bg-archive-50">
              <th className="p-3">Nom</th>
              <th className="p-3">Catégorie</th>
              <th className="p-3">Temp.</th>
              <th className="p-3">Définitif</th>
              <th className="p-3">Publié</th>
            </tr>
          </thead>
          <tbody>
            {templates.map((t) => (
              <tr key={t.id} className="border-b border-archive-100">
                <td className="p-3 font-medium">{t.name}</td>
                <td className="p-3">{t.category.name}</td>
                <td className="p-3">{t.temporaryPrice} cr</td>
                <td className="p-3">{t.permanentPrice} cr</td>
                <td className="p-3">
                  {t.isPublished ? (
                    <span className="text-green-600">Oui</span>
                  ) : (
                    <span className="text-archive-400">Non</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {templates.length === 0 && (
          <p className="p-6 text-center text-archive-500">
            Aucun template. Lancez <code>npm run db:seed</code>.
          </p>
        )}
      </div>
    </div>
  );
}
