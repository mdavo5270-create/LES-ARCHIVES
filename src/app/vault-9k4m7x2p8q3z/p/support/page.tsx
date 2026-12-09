import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/auth";
import { getAdminHome } from "@/lib/admin-routes";
import { prisma } from "@/lib/prisma";

export default async function SupportPanelHome() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/vault-9k4m7x2p8q3z/connexion");
  if (admin.adminRole !== "SUPPORT_AGENT" && admin.adminRole !== "SUPER_ADMIN") {
    redirect(getAdminHome(admin.adminRole));
  }

  const [open, users, recovery] = await Promise.all([
    prisma.assistanceRequest.count({
      where: { status: { in: ["OPEN", "IN_PROGRESS", "WAITING"] } },
    }),
    prisma.user.count({ where: { role: "USER" } }),
    prisma.assistanceRequest.count({
      where: { category: "ACCOUNT_RECOVERY", status: { in: ["OPEN", "IN_PROGRESS"] } },
    }),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-widest text-amber-600">
          Panel dédié · Support
        </p>
        <h1 className="text-2xl font-serif text-slate-900 mt-1">Espace support client</h1>
        <p className="text-xs text-slate-500 mt-1">
          Utilisateurs, demandes d&apos;assistance et communication. Pas d&apos;accès aux
          finances ni à la configuration système.
        </p>
      </div>

      <div className="grid sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <p className="text-xs text-slate-500">Tickets ouverts</p>
          <p className="text-2xl font-bold mt-1">{open}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <p className="text-xs text-slate-500">Utilisateurs</p>
          <p className="text-2xl font-bold mt-1">{users}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <p className="text-xs text-slate-500">Récupérations compte</p>
          <p className="text-2xl font-bold mt-1">{recovery}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Link
          href="/vault-9k4m7x2p8q3z/assistance"
          className="px-3 py-2 rounded-lg bg-slate-900 text-white text-xs"
        >
          Assistance
        </Link>
        <Link
          href="/vault-9k4m7x2p8q3z/utilisateurs"
          className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
        >
          Utilisateurs
        </Link>
        <Link
          href="/vault-9k4m7x2p8q3z/communication/annonces"
          className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
        >
          Annonces
        </Link>
      </div>
    </div>
  );
}
