import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatCredits, formatDate, formatFcfa } from "@/lib/utils";
import { ensureExpiringAccessNotifications } from "@/lib/notifications";
import { getTelegramConfig } from "@/lib/telegram";
import { TelegramLinkCard } from "@/components/TelegramLinkCard";

export default async function MonComptePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion");

  const [purchases, recentTx, documents, recharges, favoritesCount, unreadNotifCount, tgConfig] =
    await Promise.all([
      prisma.purchase.findMany({
        where: { userId: user.id, isActive: true },
        include: { template: { select: { name: true, slug: true } } },
        orderBy: { createdAt: "desc" },
        take: 8,
      }),
      prisma.transaction.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        take: 6,
      }),
      prisma.generatedDocument.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        take: 5,
        include: { template: { select: { name: true } } },
      }),
      prisma.recharge.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        take: 3,
      }),
      prisma.favorite.count({ where: { userId: user.id } }),
      prisma.notification.count({ where: { userId: user.id, isRead: false } }),
      getTelegramConfig(),
    ]);

  void ensureExpiringAccessNotifications(user.id).catch(() => null);

  const now = new Date();
  const activePurchases = purchases
    .filter(
      (p) =>
        p.type === "PERMANENT" ||
        (p.maxGenerations !== null
          ? p.usedGenerations < p.maxGenerations
          : Boolean(p.expiresAt && p.expiresAt > now))
    )
    .slice(0, 5);

  return (
    <div className="max-w-6xl mx-auto px-4 py-10">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-serif">
            Bonjour, {user.firstName} {user.lastName}
          </h1>
          <p className="text-sm text-archive-500 font-mono">
            {user.identifier} · {user.phone}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/templates" className="btn-secondary text-sm py-2 px-4">
            Catalogue
          </Link>
          <Link href="/mon-compte/recharger" className="btn-gold text-sm py-2 px-4">
            Recharger mon portefeuille
          </Link>
        </div>
      </div>

      {/* Navigation rapide espace utilisateur */}
      <div className="flex flex-wrap gap-2 mb-8">
        <Link
          href="/mon-compte/templates"
          className="px-4 py-1.5 rounded-full bg-white border border-archive-200 text-sm hover:bg-archive-50 transition-colors"
        >
          Mes templates
        </Link>
        <Link
          href="/mon-compte/documents"
          className="px-4 py-1.5 rounded-full bg-white border border-archive-200 text-sm hover:bg-archive-50 transition-colors"
        >
          Mes documents
        </Link>
        <Link
          href="/mon-compte/favoris"
          className="px-4 py-1.5 rounded-full bg-white border border-archive-200 text-sm hover:bg-archive-50 transition-colors"
        >
          Favoris ({favoritesCount})
        </Link>
        <Link
          href="/mon-compte/historique"
          className="px-4 py-1.5 rounded-full bg-white border border-archive-200 text-sm hover:bg-archive-50 transition-colors"
        >
          Historique complet
        </Link>
        <Link
          href="/mon-compte/notifications"
          className="px-4 py-1.5 rounded-full bg-white border border-archive-200 text-sm hover:bg-archive-50 transition-colors"
        >
          Notifications {unreadNotifCount > 0 ? `(${unreadNotifCount})` : ""}
        </Link>
        <Link
          href="/mon-compte/support"
          className="px-4 py-1.5 rounded-full bg-white border border-archive-200 text-sm hover:bg-archive-50 transition-colors"
        >
          Support client
        </Link>
        <Link
          href="/mon-compte/proposer"
          className="px-4 py-1.5 rounded-full bg-white border border-archive-200 text-sm hover:bg-archive-50 transition-colors"
        >
          Proposer un document
        </Link>
      </div>

      {/* Portefeuille */}
      <div className="grid md:grid-cols-3 gap-4 mb-6">
        <div className="card p-5">
          <p className="text-sm text-archive-500 mb-1">Solde disponible</p>
          <p className="text-3xl font-semibold text-archive-900">
            {formatCredits(user.credits)}
          </p>
          <p className="text-xs text-archive-500 mt-1">N&apos;expire jamais</p>
        </div>
        <div className="card p-5">
          <p className="text-sm text-archive-500 mb-1">Total des recharges</p>
          <p className="text-2xl font-semibold">{formatCredits(user.totalRecharged)}</p>
        </div>
        <div className="card p-5">
          <p className="text-sm text-archive-500 mb-1">Total des dépenses</p>
          <p className="text-2xl font-semibold">{formatCredits(user.totalSpent)}</p>
        </div>
      </div>

      {tgConfig.enabled && (
        <TelegramLinkCard
          botUsername={tgConfig.botUsername || "@LesArchivesNoonBot"}
          initialChatId={user.telegramChatId}
          initialEnabled={user.telegramEnabled}
        />
      )}

      <div className="grid md:grid-cols-2 gap-8">
        {/* Templates acquis */}
        <div className="card p-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="font-semibold text-lg">Mes templates actifs</h2>
            <Link href="/mon-compte/templates" className="text-sm text-archive-600 underline">
              Voir tout
            </Link>
          </div>
          {activePurchases.length === 0 ? (
            <p className="text-sm text-archive-500">
              Aucun template actif.{" "}
              <Link href="/templates" className="underline">
                Explorer le catalogue
              </Link>
            </p>
          ) : (
            <ul className="space-y-3">
              {activePurchases.map((p) => (
                <li key={p.id} className="flex justify-between items-center text-sm gap-2">
                  <Link href={`/editeur/${p.template.slug}`} className="font-medium hover:underline">
                    {p.template.name}
                  </Link>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-archive-100 text-archive-700 shrink-0">
                    {p.type === "PERMANENT"
                      ? "Définitif"
                      : p.maxGenerations !== null
                      ? `${p.maxGenerations - p.usedGenerations}/${p.maxGenerations} gén.`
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
                <li key={d.id} className="flex justify-between items-center text-sm gap-2">
                  <div>
                    <p className="font-medium">{d.title}</p>
                    <p className="text-xs text-archive-500">{formatDate(d.createdAt)}</p>
                  </div>
                  <a
                    href={`/api/documents/${d.id}/download`}
                    className="text-xs btn-secondary py-1 px-2.5 shrink-0"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    PDF
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Recharges récentes */}
        {recharges.length > 0 && (
          <div className="card p-6 md:col-span-2">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-semibold text-lg">Dernières demandes de recharge</h2>
              <Link href="/mon-compte/recharger" className="text-sm text-archive-600 underline">
                Nouvelle recharge
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-archive-500 border-b">
                    <th className="pb-2">Date</th>
                    <th className="pb-2">Montant</th>
                    <th className="pb-2">Crédits</th>
                    <th className="pb-2">Référence</th>
                    <th className="pb-2">Statut</th>
                  </tr>
                </thead>
                <tbody>
                  {recharges.map((r) => (
                    <tr key={r.id} className="border-b border-archive-100">
                      <td className="py-2">{formatDate(r.createdAt)}</td>
                      <td className="py-2">{formatFcfa(r.amountFcfa)}</td>
                      <td className="py-2">{r.credits} cr.</td>
                      <td className="py-2 font-mono text-xs">{r.paymentRef || "—"}</td>
                      <td className="py-2">
                        <span
                          className={`text-xs px-2 py-0.5 rounded ${
                            r.status === "PENDING"
                              ? "bg-amber-100 text-amber-800"
                              : r.status === "APPROVED"
                              ? "bg-green-100 text-green-800"
                              : "bg-red-100 text-red-800"
                          }`}
                        >
                          {r.status === "PENDING"
                            ? "En attente"
                            : r.status === "APPROVED"
                            ? "Validée"
                            : "Rejetée"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Historique récent */}
        <div className="card p-6 md:col-span-2">
          <div className="flex justify-between items-center mb-4">
            <h2 className="font-semibold text-lg">Historique récent du portefeuille</h2>
            <Link href="/mon-compte/historique" className="text-sm text-archive-600 underline">
              Tout l&apos;historique
            </Link>
          </div>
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
                      <td className="py-2 whitespace-nowrap">{formatDate(t.createdAt)}</td>
                      <td className="py-2">{t.type}</td>
                      <td className="py-2">{t.description}</td>
                      <td
                        className={`py-2 text-right font-medium ${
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
          )}
        </div>
      </div>
    </div>
  );
}
