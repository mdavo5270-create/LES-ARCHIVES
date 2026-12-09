import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/auth";
import { getAdminHome } from "@/lib/admin-routes";
import { prisma } from "@/lib/prisma";
import { formatFcfa } from "@/lib/utils";

export default async function FinancePanelHome() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/vault-9k4m7x2p8q3z/connexion");
  if (admin.adminRole !== "FINANCE_MANAGER" && admin.adminRole !== "SUPER_ADMIN") {
    redirect(getAdminHome(admin.adminRole));
  }

  const [pending, approvedSum, txs] = await Promise.all([
    prisma.recharge.count({ where: { status: "PENDING" } }),
    prisma.recharge.aggregate({
      where: { status: "APPROVED" },
      _sum: { amountFcfa: true },
    }),
    prisma.transaction.count(),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-widest text-amber-600">
          Panel dédié · Finance
        </p>
        <h1 className="text-2xl font-serif text-slate-900 mt-1">Espace finance</h1>
        <p className="text-xs text-slate-500 mt-1">
          Recharges, portefeuilles, transactions et tarification uniquement. Aucun accès aux
          réglages super-admin ni à la gestion des comptes administrateurs.
        </p>
      </div>

      <div className="grid sm:grid-cols-3 gap-4">
        <Link
          href="/vault-9k4m7x2p8q3z/recharges?status=PENDING"
          className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm hover:border-amber-400"
        >
          <p className="text-xs text-slate-500">Recharges en attente</p>
          <p className="text-2xl font-bold mt-1">{pending}</p>
        </Link>
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <p className="text-xs text-slate-500">Revenus validés</p>
          <p className="text-2xl font-bold mt-1">
            {formatFcfa(approvedSum._sum.amountFcfa || 0)}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <p className="text-xs text-slate-500">Transactions</p>
          <p className="text-2xl font-bold mt-1">{txs}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Link
          href="/vault-9k4m7x2p8q3z/recharges"
          className="px-3 py-2 rounded-lg bg-slate-900 text-white text-xs"
        >
          Recharges
        </Link>
        <Link
          href="/vault-9k4m7x2p8q3z/finances/portefeuilles"
          className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
        >
          Portefeuilles
        </Link>
        <Link
          href="/vault-9k4m7x2p8q3z/transactions"
          className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
        >
          Transactions
        </Link>
        <Link
          href="/vault-9k4m7x2p8q3z/tarification"
          className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
        >
          Tarification
        </Link>
      </div>
    </div>
  );
}
