import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/auth";
import { getAdminHome } from "@/lib/admin-routes";
import { prisma } from "@/lib/prisma";
import { formatCredits, formatFcfa } from "@/lib/utils";

function SimpleBarChart({
  title,
  items,
  unit = "",
  barColor = "bg-amber-500",
}: {
  title: string;
  items: { label: string; value: number }[];
  unit?: string;
  barColor?: string;
}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
      <h3 className="text-sm font-semibold text-slate-800 mb-4">{title}</h3>
      {items.length === 0 ? (
        <p className="text-xs text-slate-400">Aucune donnée disponible.</p>
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => (
            <div key={item.label} className="space-y-1">
              <div className="flex justify-between text-xs text-slate-600">
                <span className="truncate pr-2">{item.label}</span>
                <span className="font-semibold text-slate-900 shrink-0">
                  {item.value.toLocaleString("fr-FR")}
                  {unit ? ` ${unit}` : ""}
                </span>
              </div>
              <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${barColor}`}
                  style={{ width: `${Math.max(4, Math.round((item.value / max) * 100))}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default async function AdminDashboard() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/vault-9k4m7x2p8q3z/connexion");
  // Tableau de bord global = SUPER_ADMIN / ADMIN seulement
  if (admin.adminRole !== "SUPER_ADMIN" && admin.adminRole !== "ADMIN") {
    redirect(getAdminHome(admin.adminRole));
  }

  const now = new Date();
  const fourteenDaysAgo = new Date(now.getTime() - 13 * 24 * 60 * 60 * 1000);
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

  const [
    totalUsers,
    activeUsers,
    approvedRechargesAgg,
    totalRechargesCount,
    pendingRechargesCount,
    templatesCount,
    tempPurchasesCount,
    permPurchasesCount,
    documentsCount,
    openSupportCount,
    recentApprovedRecharges,
    recentSignups,
    topPurchasedTemplates,
    topGeneratedTemplates,
  ] = await Promise.all([
    prisma.user.count({ where: { role: "USER" } }),
    prisma.user.count({ where: { role: "USER", isBlocked: false } }),
    prisma.recharge.aggregate({
      where: { status: "APPROVED" },
      _sum: { amountFcfa: true, credits: true },
    }),
    prisma.recharge.count(),
    prisma.recharge.count({ where: { status: "PENDING" } }),
    prisma.template.count({ where: { isPublished: true } }),
    prisma.purchase.count({ where: { type: "TEMPORARY" } }),
    prisma.purchase.count({ where: { type: "PERMANENT" } }),
    prisma.generatedDocument.count(),
    prisma.assistanceRequest.count({
      where: { status: { in: ["OPEN", "IN_PROGRESS", "WAITING"] } },
    }),
    prisma.recharge.findMany({
      where: { status: "APPROVED", processedAt: { gte: sixMonthsAgo } },
      select: { amountFcfa: true, processedAt: true, createdAt: true },
    }),
    prisma.user.findMany({
      where: { role: "USER", createdAt: { gte: fourteenDaysAgo } },
      select: { createdAt: true },
    }),
    prisma.purchase.groupBy({
      by: ["templateId"],
      _count: { templateId: true },
      orderBy: { _count: { templateId: "desc" } },
      take: 5,
    }),
    prisma.generatedDocument.groupBy({
      by: ["templateId"],
      _count: { templateId: true },
      orderBy: { _count: { templateId: "desc" } },
      take: 5,
    }),
  ]);

  const templateIds = Array.from(
    new Set([
      ...topPurchasedTemplates.map((t) => t.templateId),
      ...topGeneratedTemplates.map((t) => t.templateId),
    ])
  );
  const templateNames =
    templateIds.length > 0
      ? await prisma.template.findMany({
          where: { id: { in: templateIds } },
          select: { id: true, name: true },
        })
      : [];
  const tplMap = new Map(templateNames.map((t) => [t.id, t.name]));

  const dailyRevenueMap = new Map<string, number>();
  const dailySignupMap = new Map<string, number>();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    const key = d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" });
    dailyRevenueMap.set(key, 0);
    dailySignupMap.set(key, 0);
  }
  for (const r of recentApprovedRecharges) {
    const dt = r.processedAt || r.createdAt;
    const key = dt.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" });
    if (dailyRevenueMap.has(key)) {
      dailyRevenueMap.set(key, (dailyRevenueMap.get(key) || 0) + r.amountFcfa);
    }
  }
  for (const u of recentSignups) {
    const key = u.createdAt.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" });
    if (dailySignupMap.has(key)) {
      dailySignupMap.set(key, (dailySignupMap.get(key) || 0) + 1);
    }
  }

  const monthlyRevenueMap = new Map<string, number>();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = d.toLocaleDateString("fr-FR", { month: "short", year: "2-digit" });
    monthlyRevenueMap.set(key, 0);
  }
  for (const r of recentApprovedRecharges) {
    const dt = r.processedAt || r.createdAt;
    const key = dt.toLocaleDateString("fr-FR", { month: "short", year: "2-digit" });
    if (monthlyRevenueMap.has(key)) {
      monthlyRevenueMap.set(key, (monthlyRevenueMap.get(key) || 0) + r.amountFcfa);
    }
  }

  const kpis = [
    { label: "Utilisateurs", value: String(totalUsers), href: "/vault-9k4m7x2p8q3z/utilisateurs" },
    { label: "Utilisateurs actifs", value: String(activeUsers), href: "/vault-9k4m7x2p8q3z/utilisateurs" },
    {
      label: "Revenus validés",
      value: formatFcfa(approvedRechargesAgg._sum.amountFcfa || 0),
      href: "/vault-9k4m7x2p8q3z/recharges",
    },
    {
      label: "Recharges",
      value: `${totalRechargesCount} (${pendingRechargesCount} en attente)`,
      href: "/vault-9k4m7x2p8q3z/recharges",
    },
    {
      label: "Crédits distribués",
      value: formatCredits(approvedRechargesAgg._sum.credits || 0),
      href: "/vault-9k4m7x2p8q3z/finances/portefeuilles",
    },
    { label: "Templates publiés", value: String(templatesCount), href: "/vault-9k4m7x2p8q3z/templates" },
    {
      label: "Achats temporaires",
      value: String(tempPurchasesCount),
      href: "/vault-9k4m7x2p8q3z/achats?type=TEMPORARY",
    },
    {
      label: "Achats définitifs",
      value: String(permPurchasesCount),
      href: "/vault-9k4m7x2p8q3z/achats?type=PERMANENT",
    },
    { label: "Documents générés", value: String(documentsCount), href: "/vault-9k4m7x2p8q3z/documents" },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-serif text-slate-900">Tableau de bord</h1>
          <p className="text-xs text-slate-500">
            Vue d'ensemble réservée aux administrateurs généraux (SUPER_ADMIN / ADMIN).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/vault-9k4m7x2p8q3z/recharges?status=PENDING"
            className="px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
          >
            Recharges en attente ({pendingRechargesCount})
          </Link>
          <Link
            href="/vault-9k4m7x2p8q3z/assistance"
            className="px-3.5 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-600"
          >
            Support ouvert ({openSupportCount})
          </Link>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {kpis.map((k) => (
          <Link
            key={k.label}
            href={k.href}
            className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm hover:border-amber-400 transition"
          >
            <p className="text-xs font-medium text-slate-500">{k.label}</p>
            <p className="text-2xl font-bold text-slate-900 mt-1">{k.value}</p>
          </Link>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <SimpleBarChart
          title="Revenus journaliers (7 derniers jours)"
          items={Array.from(dailyRevenueMap.entries()).map(([label, value]) => ({
            label,
            value,
          }))}
          unit="FCFA"
          barColor="bg-emerald-500"
        />
        <SimpleBarChart
          title="Revenus mensuels (6 derniers mois)"
          items={Array.from(monthlyRevenueMap.entries()).map(([label, value]) => ({
            label,
            value,
          }))}
          unit="FCFA"
          barColor="bg-amber-500"
        />
        <SimpleBarChart
          title="Évolution des inscriptions (7 derniers jours)"
          items={Array.from(dailySignupMap.entries()).map(([label, value]) => ({
            label,
            value,
          }))}
          unit="comptes"
          barColor="bg-indigo-500"
        />
        <div className="grid sm:grid-cols-2 gap-6">
          <SimpleBarChart
            title="Templates les plus achetés"
            items={topPurchasedTemplates.map((t) => ({
              label: tplMap.get(t.templateId) || "Template",
              value: t._count.templateId,
            }))}
            unit="achats"
            barColor="bg-slate-800"
          />
          <SimpleBarChart
            title="Documents les plus générés"
            items={topGeneratedTemplates.map((t) => ({
              label: tplMap.get(t.templateId) || "Template",
              value: t._count.templateId,
            }))}
            unit="PDF"
            barColor="bg-rose-500"
          />
        </div>
      </div>
    </div>
  );
}
