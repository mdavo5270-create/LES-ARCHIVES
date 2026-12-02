import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDate, formatCredits } from "@/lib/utils";

export default async function AdminUsersPage() {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") redirect("/connexion");

  const users = await prisma.user.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      identifier: true,
      firstName: true,
      lastName: true,
      phone: true,
      role: true,
      credits: true,
      totalRecharged: true,
      totalSpent: true,
      isBlocked: true,
      createdAt: true,
    },
  });

  return (
    <div className="max-w-6xl mx-auto px-4 py-10">
      <h1 className="text-2xl font-serif mb-6">Utilisateurs</h1>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left border-b bg-archive-50">
              <th className="p-3">Identifiant</th>
              <th className="p-3">Nom</th>
              <th className="p-3">Téléphone</th>
              <th className="p-3">Solde</th>
              <th className="p-3">Rôle</th>
              <th className="p-3">Inscrit le</th>
              <th className="p-3">Statut</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b border-archive-100">
                <td className="p-3 font-mono text-xs">{u.identifier}</td>
                <td className="p-3">
                  {u.firstName} {u.lastName}
                </td>
                <td className="p-3">{u.phone}</td>
                <td className="p-3">{formatCredits(u.credits)}</td>
                <td className="p-3">{u.role}</td>
                <td className="p-3 whitespace-nowrap">{formatDate(u.createdAt)}</td>
                <td className="p-3">
                  {u.isBlocked ? (
                    <span className="text-red-600 text-xs">Bloqué</span>
                  ) : (
                    <span className="text-green-600 text-xs">Actif</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
