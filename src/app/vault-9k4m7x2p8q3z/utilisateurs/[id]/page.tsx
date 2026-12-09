import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatCredits, formatDate } from "@/lib/utils";
import { UserActionsClient } from "./UserActionsClient";
import { isUserClosed } from "@/lib/account-ban";

export default async function AdminUserDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const admin = await requireAdminPermission("users.view");
  if (!admin) redirect("/vault-9k4m7x2p8q3z");

  const { id } = await params;
  const user = await prisma.user.findUnique({
    where: { id },
    include: {
      purchases: {
        include: { template: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
        take: 20,
      },
      documents: {
        include: { template: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
        take: 20,
      },
      transactions: {
        orderBy: { createdAt: "desc" },
        take: 30,
      },
    },
  });

  if (!user) notFound();
  const closed = await isUserClosed(user.id);

  return (
    <div className="max-w-5xl mx-auto px-4 py-10 space-y-8">
      <div>
        <Link href="/vault-9k4m7x2p8q3z/utilisateurs" className="btn-back">
          ← Retour aux utilisateurs
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-4 mt-2">
          <div>
            <h1 className="text-2xl font-serif">
              {user.firstName} {user.lastName}
            </h1>
            <p className="text-sm text-archive-600 font-mono">
              {user.identifier} · {user.phone} · Inscrit le {formatDate(user.createdAt)}
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-medium ${
              closed
                ? "bg-slate-900 text-white"
                : user.isBlocked
                ? "bg-red-100 text-red-800"
                : "bg-green-100 text-green-800"
            }`}
          >
            {closed ? "Supprimé définitivement" : user.isBlocked ? "Compte bloqué" : "Compte actif"}
          </span>
        </div>
      </div>

      <div className="grid sm:grid-cols-3 gap-4">
        <div className="card p-4">
          <p className="text-xs text-archive-500">Solde actuel</p>
          <p className="text-2xl font-semibold">{formatCredits(user.credits)}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-archive-500">Total rechargé</p>
          <p className="text-2xl font-semibold">{formatCredits(user.totalRecharged)}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-archive-500">Total dépensé</p>
          <p className="text-2xl font-semibold">{formatCredits(user.totalSpent)}</p>
        </div>
      </div>

      <UserActionsClient
        userId={user.id}
        initialProfile={{
          firstName: user.firstName,
          lastName: user.lastName,
          phone: user.phone,
        }}
        isBlocked={user.isBlocked}
        isClosed={closed}
        isSelf={user.id === admin.id}
      />

      <div className="grid md:grid-cols-2 gap-6">
        <div className="card p-5">
          <h2 className="font-semibold mb-3">Achats ({user.purchases.length})</h2>
          {user.purchases.length === 0 ? (
            <p className="text-sm text-archive-500">Aucun achat.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {user.purchases.map((p) => (
                <li key={p.id} className="flex justify-between border-b border-archive-100 pb-2">
                  <div>
                    <p className="font-medium">{p.template.name}</p>
                    <p className="text-xs text-archive-500">
                      {p.type} · {p.creditsSpent} cr.
                    </p>
                  </div>
                  <span className="text-xs text-archive-500">{formatDate(p.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card p-5">
          <h2 className="font-semibold mb-3">Documents générés ({user.documents.length})</h2>
          {user.documents.length === 0 ? (
            <p className="text-sm text-archive-500">Aucun document.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {user.documents.map((d) => (
                <li key={d.id} className="flex justify-between border-b border-archive-100 pb-2">
                  <div>
                    <p className="font-medium">{d.title}</p>
                    <p className="text-xs text-archive-500">{d.template.name}</p>
                  </div>
                  <a
                    href={`/api/documents/${d.id}/download`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs underline text-archive-700"
                  >
                    PDF
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="card p-5 overflow-x-auto">
        <h2 className="font-semibold mb-3">Historique des transactions</h2>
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
            {user.transactions.map((t) => (
              <tr key={t.id} className="border-b border-archive-100">
                <td className="py-2 whitespace-nowrap">{formatDate(t.createdAt)}</td>
                <td className="py-2">{t.type}</td>
                <td className="py-2">{t.description}</td>
                <td
                  className={`py-2 text-right ${
                    t.amount > 0 ? "text-green-600" : "text-red-600"
                  }`}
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
    </div>
  );
}
