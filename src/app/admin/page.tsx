import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export default async function AdminDashboard() {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") redirect("/connexion");

  const [
    usersCount,
    templatesCount,
    pendingRecharges,
    openAssistance,
    recentPurchases,
    totalCreditsSold,
  ] = await Promise.all([
    prisma.user.count({ where: { role: "USER" } }),
    prisma.template.count({ where: { isPublished: true } }),
    prisma.recharge.count({ where: { status: "PENDING" } }),
    prisma.assistanceRequest.count({ where: { status: "OPEN" } }),
    prisma.purchase.count({
      where: { createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } },
    }),
    prisma.transaction.aggregate({
      where: { type: "PURCHASE" },
      _sum: { amount: true },
    }),
  ]);

  const stats = [
    { label: "Utilisateurs", value: usersCount, href: "/admin/utilisateurs" },
    { label: "Templates publiés", value: templatesCount, href: "/admin/templates" },
    { label: "Recharges en attente", value: pendingRecharges, href: "/admin/recharges" },
    { label: "Demandes assistance", value: openAssistance, href: "/admin/assistance" },
    { label: "Achats (7 jours)", value: recentPurchases, href: "/admin/achats" },
    {
      label: "Crédits dépensés (total)",
      value: Math.abs(totalCreditsSold._sum.amount || 0),
      href: "/admin/transactions",
    },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 py-10">
      <h1 className="text-2xl font-serif mb-8">Administration — LES ARCHIVES</h1>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-10">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="card p-5 hover:shadow-md transition">
            <p className="text-sm text-archive-500">{s.label}</p>
            <p className="text-3xl font-semibold mt-1">{s.value}</p>
          </Link>
        ))}
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Link href="/admin/recharges" className="btn-primary text-center">
          Valider les recharges
        </Link>
        <Link href="/admin/templates" className="btn-secondary text-center">
          Gérer les templates
        </Link>
        <Link href="/admin/utilisateurs" className="btn-secondary text-center">
          Utilisateurs
        </Link>
        <Link href="/admin/assistance" className="btn-secondary text-center">
          Assistance
        </Link>
      </div>
    </div>
  );
}
