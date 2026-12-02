import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/utils";

export default async function AdminAssistancePage() {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") redirect("/connexion");

  const requests = await prisma.assistanceRequest.findMany({
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 50,
  });

  return (
    <div className="max-w-4xl mx-auto px-4 py-10">
      <h1 className="text-2xl font-serif mb-6">Assistance & récupération de comptes</h1>

      <div className="space-y-4">
        {requests.map((r) => (
          <div key={r.id} className="card p-5">
            <div className="flex justify-between items-start mb-2">
              <div>
                <p className="font-medium">
                  {r.firstName} {r.lastName} — {r.phone}
                </p>
                <p className="text-xs text-archive-500">{formatDate(r.createdAt)}</p>
              </div>
              <span
                className={`text-xs px-2 py-0.5 rounded ${
                  r.status === "OPEN"
                    ? "bg-amber-100 text-amber-800"
                    : "bg-green-100 text-green-800"
                }`}
              >
                {r.status}
              </span>
            </div>
            <p className="text-sm text-archive-700 whitespace-pre-wrap">{r.message}</p>
          </div>
        ))}
        {requests.length === 0 && (
          <p className="text-center text-archive-500">Aucune demande.</p>
        )}
      </div>
    </div>
  );
}
