import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDate, formatFcfa } from "@/lib/utils";
import { ApproveRechargeButton } from "./ApproveRechargeButton";

export default async function AdminRechargesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const user = await requireAdminPermission("finances.view");
  if (!user) redirect("/vault-9k4m7x2p8q3z");

  const { status } = await searchParams;
  const where: Record<string, unknown> = {};
  if (status && ["PENDING", "APPROVED", "REJECTED"].includes(status)) {
    where.status = status;
  }

  const recharges = await prisma.recharge.findMany({
    where,
    include: {
      user: { select: { id: true, identifier: true, firstName: true, lastName: true, phone: true } },
    },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 150,
  });

  return (
    <div className="max-w-6xl mx-auto px-4 py-10">
      <h1 className="text-2xl font-serif mb-6">Gestion des recharges</h1>

      <div className="flex flex-wrap gap-2 mb-6">
        {[
          { key: "", label: "Toutes" },
          { key: "PENDING", label: "En attente" },
          { key: "APPROVED", label: "Validées" },
          { key: "REJECTED", label: "Rejetées" },
        ].map((f) => (
          <Link
            key={f.key}
            href={f.key ? `/vault-9k4m7x2p8q3z/recharges?status=${f.key}` : "/vault-9k4m7x2p8q3z/recharges"}
            className={`px-3 py-1.5 rounded-full text-xs ${
              (status || "") === f.key
                ? "bg-archive-800 text-white"
                : "bg-archive-100 text-archive-700"
            }`}
          >
            {f.label}
          </Link>
        ))}
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left border-b bg-archive-50">
              <th className="p-3">Date</th>
              <th className="p-3">Utilisateur</th>
              <th className="p-3">Montant</th>
              <th className="p-3">Crédits</th>
              <th className="p-3">Réf. / Preuve</th>
              <th className="p-3">Statut</th>
              <th className="p-3">Action</th>
            </tr>
          </thead>
          <tbody>
            {recharges.map((r) => (
              <tr key={r.id} className="border-b border-archive-100">
                <td className="p-3 whitespace-nowrap">{formatDate(r.createdAt)}</td>
                <td className="p-3">
                  <Link href={`/vault-9k4m7x2p8q3z/utilisateurs/${r.user.id}`} className="hover:underline">
                    <div className="font-mono text-xs">{r.user.identifier}</div>
                    <div>
                      {r.user.firstName} {r.user.lastName}
                    </div>
                  </Link>
                  <div className="text-archive-500 text-xs">{r.user.phone}</div>
                </td>
                <td className="p-3 whitespace-nowrap">{formatFcfa(r.amountFcfa)}</td>
                <td className="p-3 font-medium">{r.credits} cr.</td>
                <td className="p-3 text-xs">
                  <div className="font-mono">{r.paymentRef || "—"}</div>
                  {r.proofUrl && (
                    <a
                      href={`/api/recharges/${r.id}/proof`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline text-archive-700"
                    >
                      Ouvrir preuve
                    </a>
                  )}
                </td>
                <td className="p-3">
                  <span
                    className={`px-2 py-0.5 rounded text-xs ${
                      r.status === "PENDING"
                        ? "bg-amber-100 text-amber-800"
                        : r.status === "APPROVED"
                        ? "bg-green-100 text-green-800"
                        : "bg-red-100 text-red-800"
                    }`}
                  >
                    {r.status}
                  </span>
                  {r.adminNote && (
                    <p className="text-xs text-archive-500 mt-1">{r.adminNote}</p>
                  )}
                </td>
                <td className="p-3">
                  {r.status === "PENDING" && (
                    <ApproveRechargeButton rechargeId={r.id} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {recharges.length === 0 && (
          <p className="p-6 text-center text-archive-500">Aucune recharge.</p>
        )}
      </div>
    </div>
  );
}
