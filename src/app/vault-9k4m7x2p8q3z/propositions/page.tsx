import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { listProposals } from "@/lib/proposals";
import { PropositionsClient } from "./PropositionsClient";

export const dynamic = "force-dynamic";

export default async function PropositionsPage() {
  const admin = await requireAdminPermission("templates.manage");
  if (!admin) redirect("/vault-9k4m7x2p8q3z");
  const [items, templates] = await Promise.all([
    listProposals(),
    prisma.template.findMany({
      where: { isPublished: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/vault-9k4m7x2p8q3z/templates" className="btn-back">
          ← Bibliothèque
        </Link>
        <h1 className="text-2xl font-serif mt-3">Propositions de documents</h1>
        <p className="text-sm text-slate-600 mt-1 max-w-2xl">
          Créez le template dans la bibliothèque à partir du fichier, puis acceptez la proposition
          en le reliant. L'auteur reçoit 100 crédits et l'accès définitif gratuit.
        </p>
      </div>
      <PropositionsClient items={items} templates={templates} />
    </div>
  );
}
