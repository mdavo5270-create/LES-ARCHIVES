import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/utils";

export default async function AdminTransactionsPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const admin = await requireAdminPermission("finances.view");
  if (!admin) redirect("/vault-9k4m7x2p8q3z");

  const { type } = await searchParams;
  const validTypes = ["RECHARGE", "PURCHASE", "REFUND", "ADMIN_CREDIT", "ADMIN_DEBIT"];
  const where: Record<string, unknown> = {};
  if (type && validTypes.includes(type)) where.type = type;

  const transactions = await prisma.transaction.findMany({
    where,
    include: {
      user: { select: { id: true, identifier: true, firstName: true, lastName: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return (
    <div className="max-w-7xl mx-auto px-4 py-10">
      <h1 className="text-2xl font-serif mb-6">Historique financier &amp; transactions</h1>

      <div className="flex flex-wrap gap-2 mb-6">
        <Link
          href="/vault-9k4m7x2p8q3z/transactions"
          className={`px-3 py-1.5 rounded-full text-xs ${
            !type ? "bg-archive-800 text-white" : "bg-archive-100 text-archive-700"
          }`}
        >
          Toutes
        </Link>
        {validTypes.map((t) => (
          <Link
            key={t}
            href={`/vault-9k4m7x2p8q3z/transactions?type=${t}`}
            className={`px-3 py-1.5 rounded-full text-xs ${
              type === t ? "bg-archive-800 text-white" : "bg-archive-100 text-archive-700"
            }`}
          >
            {t}
          </Link>
        ))}
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left border-b bg-archive-50">
              <th className="p-3">Date</th>
              <th className="p-3">Utilisateur</th>
              <th className="p-3">Type</th>
              <th className="p-3">Description</th>
              <th className="p-3 text-right">Crédits</th>
              <th className="p-3 text-right">Solde après</th>
            </tr>
          </thead>
          <tbody>
            {transactions.map((t) => (
              <tr key={t.id} className="border-b border-archive-100">
                <td className="p-3 whitespace-nowrap">{formatDate(t.createdAt)}</td>
                <td className="p-3">
                  <Link href={`/vault-9k4m7x2p8q3z/utilisateurs/${t.user.id}`} className="hover:underline">
                    <span className="font-mono text-xs">{t.user.identifier}</span> —{" "}
                    {t.user.firstName} {t.user.lastName}
                  </Link>
                </td>
                <td className="p-3 text-xs font-mono">{t.type}</td>
                <td className="p-3">{t.description}</td>
                <td
                  className={`p-3 text-right font-medium ${
                    t.amount > 0 ? "text-green-600" : "text-red-600"
                  }`}
                >
                  {t.amount > 0 ? "+" : ""}
                  {t.amount}
                </td>
                <td className="p-3 text-right">{t.balanceAfter}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {transactions.length === 0 && (
          <p className="p-6 text-center text-archive-500">Aucune transaction.</p>
        )}
      </div>
    </div>
  );
}
