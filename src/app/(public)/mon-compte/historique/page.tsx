import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatCredits, formatDate } from "@/lib/utils";

const TYPE_LABELS: Record<string, string> = {
  RECHARGE: "Recharge",
  PURCHASE: "Achat template",
  REFUND: "Remboursement",
  ADMIN_CREDIT: "Crédit admin",
  ADMIN_DEBIT: "Débit admin",
};

export default async function HistoriquePage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion");

  const { type } = await searchParams;
  const validTypes = ["RECHARGE", "PURCHASE", "REFUND", "ADMIN_CREDIT", "ADMIN_DEBIT"];
  const where: Record<string, unknown> = { userId: user.id };
  if (type && validTypes.includes(type)) {
    where.type = type;
  }

  const transactions = await prisma.transaction.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <Link href="/mon-compte" className="text-sm text-archive-500 underline mb-4 inline-block">
        ← Mon compte
      </Link>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <h1 className="text-2xl font-serif">Historique du portefeuille</h1>
        <p className="text-sm font-medium text-archive-800">
          Solde actuel : {formatCredits(user.credits)}
        </p>
      </div>

      <div className="flex flex-wrap gap-2 mb-6">
        <Link
          href="/mon-compte/historique"
          className={`px-3 py-1.5 rounded-full text-xs ${
            !type ? "bg-archive-800 text-white" : "bg-archive-100 text-archive-700"
          }`}
        >
          Toutes
        </Link>
        {validTypes.map((t) => (
          <Link
            key={t}
            href={`/mon-compte/historique?type=${t}`}
            className={`px-3 py-1.5 rounded-full text-xs ${
              type === t ? "bg-archive-800 text-white" : "bg-archive-100 text-archive-700"
            }`}
          >
            {TYPE_LABELS[t]}
          </Link>
        ))}
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left border-b bg-archive-50">
              <th className="p-3">Date</th>
              <th className="p-3">Opération</th>
              <th className="p-3">Description</th>
              <th className="p-3 text-right">Montant</th>
              <th className="p-3 text-right">Solde après</th>
            </tr>
          </thead>
          <tbody>
            {transactions.map((t) => (
              <tr key={t.id} className="border-b border-archive-100">
                <td className="p-3 whitespace-nowrap">{formatDate(t.createdAt)}</td>
                <td className="p-3">{TYPE_LABELS[t.type] || t.type}</td>
                <td className="p-3">{t.description}</td>
                <td
                  className={`p-3 text-right font-medium ${
                    t.amount > 0 ? "text-green-600" : "text-red-600"
                  }`}
                >
                  {t.amount > 0 ? "+" : ""}
                  {t.amount} cr.
                </td>
                <td className="p-3 text-right">{t.balanceAfter} cr.</td>
              </tr>
            ))}
          </tbody>
        </table>
        {transactions.length === 0 && (
          <p className="p-6 text-center text-archive-500">Aucune opération trouvée.</p>
        )}
      </div>
    </div>
  );
}
