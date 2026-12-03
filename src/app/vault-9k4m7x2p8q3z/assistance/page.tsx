import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/utils";
import { AssistanceActionsClient } from "./AssistanceActionsClient";

const CATEGORY_LABELS: Record<string, string> = {
  ACCOUNT_RECOVERY: "Récupération de compte",
  PAYMENT_ISSUE: "Problème de paiement",
  PDF_ISSUE: "Problème génération PDF",
  COMPLAINT: "Réclamation",
  GENERAL: "Demande générale",
};

const STATUS_LABELS: Record<string, string> = {
  OPEN: "Nouveau",
  IN_PROGRESS: "En cours",
  WAITING: "En attente",
  RESOLVED: "Résolu",
  CLOSED: "Fermé",
};

export default async function AdminAssistancePage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const admin = await requireAdminPermission("support.view");
  if (!admin) redirect("/vault-9k4m7x2p8q3z");

  const { category } = await searchParams;
  const where: Record<string, unknown> = {};
  if (category && CATEGORY_LABELS[category]) {
    where.category = category;
  }

  const requests = await prisma.assistanceRequest.findMany({
    where,
    include: {
      user: { select: { id: true, identifier: true, firstName: true, lastName: true, phone: true } },
    },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 100,
  });

  const phonesWithoutUser = requests.filter((r) => !r.user).map((r) => r.phone);
  const matchedByPhone =
    phonesWithoutUser.length > 0
      ? await prisma.user.findMany({
          where: { phone: { in: phonesWithoutUser } },
          select: { id: true, identifier: true, firstName: true, lastName: true, phone: true },
        })
      : [];
  const phoneMap = new Map(matchedByPhone.map((u) => [u.phone, u]));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-serif text-slate-900">Support client &amp; Assistance</h1>
        <p className="text-xs text-slate-500 mt-1">
          Centralise les récupérations de compte, problèmes de paiement, incidents PDF, réclamations et demandes générales.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Link
          href="/vault-9k4m7x2p8q3z/assistance"
          className={`px-3 py-1.5 rounded-full text-xs font-medium ${
            !category
              ? "bg-slate-900 text-white"
              : "bg-white border border-slate-200 text-slate-700"
          }`}
        >
          Toutes
        </Link>
        {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
          <Link
            key={k}
            href={`/vault-9k4m7x2p8q3z/assistance?category=${k}`}
            className={`px-3 py-1.5 rounded-full text-xs font-medium ${
              category === k
                ? "bg-slate-900 text-white"
                : "bg-white border border-slate-200 text-slate-700"
            }`}
          >
            {label}
          </Link>
        ))}
      </div>

      <div className="space-y-4">
        {requests.map((r) => {
          const matchedUser = r.user || phoneMap.get(r.phone) || null;
          return (
            <div key={r.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
              <div className="flex flex-wrap justify-between items-start gap-2 mb-2">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                      {CATEGORY_LABELS[r.category] || r.category}
                    </span>
                    <span className="text-xs text-slate-400">{formatDate(r.createdAt)}</span>
                  </div>
                  <p className="font-medium text-slate-900">
                    {r.firstName} {r.lastName} — <span className="font-mono">{r.phone}</span>
                  </p>
                  {matchedUser ? (
                    <p className="text-xs text-emerald-700 mt-1">
                      Compte correspondant :{" "}
                      <Link
                        href={`/vault-9k4m7x2p8q3z/utilisateurs/${matchedUser.id}`}
                        className="underline font-mono"
                      >
                        {matchedUser.identifier} ({matchedUser.firstName} {matchedUser.lastName})
                      </Link>
                    </p>
                  ) : (
                    <p className="text-xs text-red-600 mt-1">
                      Aucun compte trouvé avec ce numéro de téléphone.
                    </p>
                  )}
                </div>
                <span
                  className={`text-xs px-2.5 py-0.5 rounded font-medium ${
                    r.status === "OPEN"
                      ? "bg-amber-100 text-amber-800"
                      : r.status === "IN_PROGRESS"
                      ? "bg-blue-100 text-blue-800"
                      : r.status === "WAITING"
                      ? "bg-purple-100 text-purple-800"
                      : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  {STATUS_LABELS[r.status] || r.status}
                </span>
              </div>

              <p className="text-sm text-slate-700 whitespace-pre-wrap bg-slate-50 p-3 rounded">
                {r.message}
              </p>

              <AssistanceActionsClient
                requestId={r.id}
                currentStatus={r.status}
                currentNote={r.adminNote}
                hasMatchedUser={Boolean(matchedUser)}
              />
            </div>
          );
        })}
        {requests.length === 0 && (
          <p className="text-center text-slate-400 py-8">Aucune demande dans cette catégorie.</p>
        )}
      </div>
    </div>
  );
}
