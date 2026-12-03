import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDate, formatCredits } from "@/lib/utils";

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  const admin = await requireAdminPermission("users.view");
  if (!admin) redirect("/vault-9k4m7x2p8q3z");

  const { q, status } = await searchParams;
  const search = q?.trim() || "";

  const where: Record<string, unknown> = { role: "USER" };
  if (status === "blocked") where.isBlocked = true;
  if (status === "active") where.isBlocked = false;
  if (search) {
    where.OR = [
      { identifier: { contains: search, mode: "insensitive" } },
      { firstName: { contains: search, mode: "insensitive" } },
      { lastName: { contains: search, mode: "insensitive" } },
      { phone: { contains: search, mode: "insensitive" } },
    ];
  }

  const users = await prisma.user.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      identifier: true,
      firstName: true,
      lastName: true,
      phone: true,
      credits: true,
      totalRecharged: true,
      totalSpent: true,
      isBlocked: true,
      createdAt: true,
      _count: { select: { purchases: true, documents: true } },
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-2xl font-serif text-slate-900">
          Utilisateurs ({users.length})
        </h1>
        <form action="/vault-9k4m7x2p8q3z/utilisateurs" method="GET" className="flex gap-2">
          {status && <input type="hidden" name="status" value={status} />}
          <input
            type="text"
            name="q"
            defaultValue={search}
            placeholder="Nom, téléphone ou ID..."
            className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm bg-white w-64"
          />
          <button
            type="submit"
            className="px-4 py-1.5 rounded-lg bg-slate-900 text-white text-sm font-medium"
          >
            Filtrer
          </button>
        </form>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { key: "", label: "Tous" },
          { key: "active", label: "Actifs" },
          { key: "blocked", label: "Bloqués" },
        ].map((f) => (
          <Link
            key={f.key}
            href={
              f.key
                ? `/vault-9k4m7x2p8q3z/utilisateurs?status=${f.key}${search ? `&q=${encodeURIComponent(search)}` : ""}`
                : `/vault-9k4m7x2p8q3z/utilisateurs${search ? `?q=${encodeURIComponent(search)}` : ""}`
            }
            className={`px-3 py-1.5 rounded-full text-xs font-medium ${
              (status || "") === f.key
                ? "bg-slate-900 text-white"
                : "bg-white border border-slate-200 text-slate-700"
            }`}
          >
            {f.label}
          </Link>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left border-b bg-slate-50 text-slate-600">
              <th className="p-3">ID</th>
              <th className="p-3">Nom &amp; Prénom</th>
              <th className="p-3">Téléphone</th>
              <th className="p-3">Solde</th>
              <th className="p-3">Activité</th>
              <th className="p-3">Inscription</th>
              <th className="p-3">Statut</th>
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
                <td className="p-3 font-semibold">{formatCredits(u.credits)}</td>
                <td className="p-3 text-xs text-slate-500">
                  {u._count.purchases} achat(s) · {u._count.documents} PDF
                </td>
                <td className="p-3 whitespace-nowrap text-xs">{formatDate(u.createdAt)}</td>
                <td className="p-3">
                  {u.isBlocked ? (
                    <span className="px-2 py-0.5 rounded bg-red-100 text-red-700 text-xs font-medium">
                      Bloqué
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 text-xs font-medium">
                      Actif
                    </span>
                  )}
                </td>
                <td className="p-3">
                  <Link
                    href={`/vault-9k4m7x2p8q3z/utilisateurs/${u.id}`}
                    className="px-2.5 py-1 rounded border border-slate-300 text-xs font-medium hover:bg-slate-50"
                  >
                    Gérer
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {users.length === 0 && (
          <p className="p-6 text-center text-slate-400">Aucun utilisateur trouvé.</p>
        )}
      </div>
    </div>
  );
}
