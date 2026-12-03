import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/utils";

export default async function AdminAchatsPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const admin = await requireAdminPermission("commercial.view");
  if (!admin) redirect("/vault-9k4m7x2p8q3z");

  const { type } = await searchParams;
  const where: Record<string, unknown> = {};
  if (type === "TEMPORARY" || type === "PERMANENT") {
    where.type = type;
  }

  const now = new Date();
  const purchases = await prisma.purchase.findMany({
    where,
    include: {
      user: { select: { id: true, identifier: true, firstName: true, lastName: true } },
      template: { select: { name: true, slug: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-serif text-slate-900">Achats et Licences</h1>
        <Link
          href="/vault-9k4m7x2p8q3z/commercial"
          className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium bg-white"
        >
          Statistiques de vente
        </Link>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { key: "", label: "Tous les achats" },
          { key: "TEMPORARY", label: "Achats temporaires (24h)" },
          { key: "PERMANENT", label: "Achats définitifs" },
        ].map((f) => (
          <Link
            key={f.key}
            href={f.key ? `/vault-9k4m7x2p8q3z/achats?type=${f.key}` : "/vault-9k4m7x2p8q3z/achats"}
            className={`px-3 py-1.5 rounded-full text-xs font-medium ${
              (type || "") === f.key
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
              <th className="p-3">Date d&apos;achat</th>
              <th className="p-3">Utilisateur</th>
              <th className="p-3">Template</th>
              <th className="p-3">Licence</th>
              <th className="p-3">Prix payé</th>
              <th className="p-3">Statut / Expiration</th>
            </tr>
          </thead>
          <tbody>
            {purchases.map((p) => {
              const isValid =
                p.isActive &&
                (p.type === "PERMANENT" || (p.expiresAt && p.expiresAt > now));
              return (
                <tr key={p.id} className="border-b border-slate-100">
                  <td className="p-3 whitespace-nowrap text-xs">{formatDate(p.createdAt)}</td>
                  <td className="p-3">
                    <Link href={`/vault-9k4m7x2p8q3z/utilisateurs/${p.user.id}`} className="hover:underline">
                      <span className="font-mono text-xs">{p.user.identifier}</span> —{" "}
                      {p.user.firstName} {p.user.lastName}
                    </Link>
                  </td>
                  <td className="p-3 font-medium">{p.template.name}</td>
                  <td className="p-3">
                    {p.type === "PERMANENT" ? "Définitif" : "Temporaire (24h)"}
                  </td>
                  <td className="p-3 font-semibold">{p.creditsSpent} cr.</td>
                  <td className="p-3">
                    {isValid ? (
                      <span className="text-xs px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                        {p.type === "PERMANENT"
                          ? "Licence active (illimitée)"
                          : `Expire ${formatDate(p.expiresAt!)}`}
                      </span>
                    ) : (
                      <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                        Expiré
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {purchases.length === 0 && (
          <p className="p-6 text-center text-slate-400">Aucun achat enregistré.</p>
        )}
      </div>
    </div>
  );
}
