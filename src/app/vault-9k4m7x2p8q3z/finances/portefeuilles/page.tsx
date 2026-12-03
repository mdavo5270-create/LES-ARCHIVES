import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatCredits } from "@/lib/utils";

export default async function AdminPortefeuillesPage() {
  const admin = await requireAdminPermission("finances.view");
  if (!admin) redirect("/vault-9k4m7x2p8q3z");

  const [agg, users] = await Promise.all([
    prisma.user.aggregate({
      where: { role: "USER" },
      _sum: { credits: true, totalRecharged: true, totalSpent: true },
    }),
    prisma.user.findMany({
      where: { role: "USER" },
      select: {
        id: true,
        identifier: true,
        firstName: true,
        lastName: true,
        phone: true,
        credits: true,
        totalRecharged: true,
        totalSpent: true,
      },
      orderBy: { credits: "desc" },
      take: 200,
    }),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-serif text-slate-900">Portefeuilles &amp; Crédits</h1>
        <Link
          href="/vault-9k4m7x2p8q3z/tarification"
          className="px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium"
        >
          Configurer FCFA / Crédits
        </Link>
      </div>

      <div className="grid sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <p className="text-xs text-slate-500">Crédits distribués (total)</p>
          <p className="text-2xl font-bold text-emerald-700 mt-1">
            {formatCredits(agg._sum.totalRecharged || 0)}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <p className="text-xs text-slate-500">Crédits consommés (total)</p>
          <p className="text-2xl font-bold text-amber-700 mt-1">
            {formatCredits(agg._sum.totalSpent || 0)}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <p className="text-xs text-slate-500">Crédits restants en circulation</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">
            {formatCredits(agg._sum.credits || 0)}
          </p>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left border-b bg-slate-50 text-slate-600">
              <th className="p-3">ID</th>
              <th className="p-3">Utilisateur</th>
              <th className="p-3">Téléphone</th>
              <th className="p-3 text-right">Distribués</th>
              <th className="p-3 text-right">Consommés</th>
              <th className="p-3 text-right">Solde actuel</th>
              <th className="p-3">Action</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b border-slate-100">
                <td className="p-3 font-mono text-xs font-semibold">{u.identifier}</td>
                <td className="p-3 font-medium">
                  {u.lastName} {u.firstName}
                </td>
                <td className="p-3">{u.phone}</td>
                <td className="p-3 text-right text-emerald-700">
                  {formatCredits(u.totalRecharged)}
                </td>
                <td className="p-3 text-right text-amber-700">
                  {formatCredits(u.totalSpent)}
                </td>
                <td className="p-3 text-right font-bold">{formatCredits(u.credits)}</td>
                <td className="p-3">
                  <Link
                    href={`/vault-9k4m7x2p8q3z/utilisateurs/${u.id}`}
                    className="px-2.5 py-1 rounded border border-slate-300 text-xs hover:bg-slate-50"
                  >
                    Créditer / Débiter
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
