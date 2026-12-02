import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatCredits, formatDate } from "@/lib/utils";

export default async function MonComptePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion");

  const [purchases, recentTx, documents] = await Promise.all([
    prisma.purchase.findMany({
      where: {
        userId: user.id,
        isActive: true,
        OR: [
          { type: "PERMANENT" },
          { type: "TEMPORARY", expiresAt: { gt: new Date() } },
        ],
      },
      include: { template: { select: { name: true, slug: true } } },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.transaction.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.generatedDocument.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 5,
      include: { template: { select: { name: true } } },
    }),
  ]);

  return (
    <div className="max-w-6xl mx-auto px-4 py-10">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-serif">
            Bonjour, {user.firstName} {user.lastName}
          </h1>
          <p className="text-sm text-archive-500 font-mono">{user.identifier}</p>
        </div>
        <Link href="/mon-compte/recharger" className="btn-gold">
          Recharger mon portefeuille
        </Link>
      </div>

      {/* Portefeuille */}
      <div className="grid md:grid-cols-3 gap-4 mb-10">
        <div className="card p-5">
          <p className="text-sm text-archive-500 mb-1">Solde disponible</p>
          <p className="text-3xl font-semibold text-archive-900">
            {formatCredits(user.credits)}
          </p>
        </div>
        <div className="card p-5">
          <p className="text-sm text-archive-500 mb-1">Total recharges</p>
          <p className="text-2xl font-semibold">{formatCredits(user.totalRecharged)}</p>
        </div>
        <div className="card p-5">
          <p className="text-sm text-archive-500 mb-1">Total dépenses</p>
          <p className="text-2xl font-semibold">{formatCredits(user.totalSpent)}</p>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-8">
        {/* Templates acquis */}
        <div className="card p-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="font-semibold text-lg">Mes templates</h2>
            <Link href="/mon-compte/templates" className="text-sm text-archive-600 underline">
              Voir tout
            </Link>
          </div>
          {purchases.length === 0 ? (
            <p className="text-sm text-archive-500">
              Aucun template acquis.{" "}
              <Link href="/templates" className="underline">
                Explorer le catalogue
              </Link>
            </p>
          ) : (
            <ul className="space-y-3">
              {purchases.map((p) => (
                <li key={p.id} className="flex justify-between text-sm">
                  <span>{p.template.name}</span>
                  <span className="text-archive-500">
                    {p.type === "PERMANENT"
                      ? "Définitif"
                      : `Expire ${formatDate(p.expiresAt!)}`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Documents générés */}
        <div className="card p-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="font-semibold text-lg">Mes documents</h2>
            <Link href="/mon-compte/documents" className="text-sm text-archive-600 underline">
              Voir tout
            </Link>
          </div>
          {documents.length === 0 ? (
            <p className="text-sm text-archive-500">Aucun document généré pour le moment.</p>
          ) : (
            <ul className="space-y-3">
              {documents.map((d) => (
                <li key={d.id} className="flex justify-between text-sm">
                  <span>{d.title}</span>
                  <span className="text-archive-500">{formatDate(d.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Historique récent */}
        <div className="card p-6 md:col-span-2">
          <h2 className="font-semibold text-lg mb-4">Historique récent</h2>
          {recentTx.length === 0 ? (
            <p className="text-sm text-archive-500">Aucune transaction.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-archive-500 border-b">
                    <th className="pb-2">Date</th>
                    <th className="pb-2">Type</th>
                    <th className="pb-2">Description</th>
                    <th className="pb-2 text-right">Montant</th>
                    <th className="pb-2 text-right">Solde</th>
                  </tr>
                </thead>
                <tbody>
                  {recentTx.map((t) => (
                    <tr key={t.id} className="border-b border-archive-100">
                      <td className="py-2">{formatDate(t.createdAt)}</td>
                      <td className="py-2">{t.type}</td>
                      <td className="py-2">{t.description}</td>
                      <td
                        className={`py-2 text-right ${t.amount > 0 ? "text-green-600" : "text-red-600"}`}
                      >
                        {t.amount > 0 ? "+" : ""}
                        {t.amount}
                      </td>
                      <td className="py-2 text-right">{t.balanceAfter}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
