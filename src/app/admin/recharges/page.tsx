import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDate, formatFcfa } from "@/lib/utils";
import { ApproveRechargeButton } from "./ApproveRechargeButton";

export default async function AdminRechargesPage() {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") redirect("/connexion");

  const recharges = await prisma.recharge.findMany({
    include: {
      user: { select: { identifier: true, firstName: true, lastName: true, phone: true } },
    },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 100,
  });

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <h1 className="text-2xl font-serif mb-6">Recharges</h1>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left border-b bg-archive-50">
              <th className="p-3">Date</th>
              <th className="p-3">Utilisateur</th>
              <th className="p-3">Montant</th>
              <th className="p-3">Crédits</th>
              <th className="p-3">Réf.</th>
              <th className="p-3">Statut</th>
              <th className="p-3">Action</th>
            </tr>
          </thead>
          <tbody>
            {recharges.map((r) => (
              <tr key={r.id} className="border-b border-archive-100">
                <td className="p-3 whitespace-nowrap">{formatDate(r.createdAt)}</td>
                <td className="p-3">
                  <div className="font-mono text-xs">{r.user.identifier}</div>
                  <div>
                    {r.user.firstName} {r.user.lastName}
                  </div>
                  <div className="text-archive-500">{r.user.phone}</div>
                </td>
                <td className="p-3">{formatFcfa(r.amountFcfa)}</td>
                <td className="p-3">{r.credits}</td>
                <td className="p-3 font-mono text-xs">{r.paymentRef || "—"}</td>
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
