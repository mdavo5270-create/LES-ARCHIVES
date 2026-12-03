import { redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/utils";

export default async function AdminJournauxPage() {
  const admin = await requireAdminPermission("audit.view");
  if (!admin) redirect("/vault-9k4m7x2p8q3z");

  const logs = await prisma.auditLog.findMany({
    include: {
      user: { select: { identifier: true, firstName: true, lastName: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 150,
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-serif text-slate-900">Journaux d&apos;activité &amp; Audit</h1>

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-sm">
        <table className="w-full text-xs sm:text-sm">
          <thead>
            <tr className="text-left border-b bg-slate-50 text-slate-600">
              <th className="p-3">Date</th>
              <th className="p-3">Responsable</th>
              <th className="p-3">Action</th>
              <th className="p-3">Entité</th>
              <th className="p-3">Détails</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((log) => (
              <tr key={log.id} className="border-b border-slate-100">
                <td className="p-3 whitespace-nowrap text-xs">{formatDate(log.createdAt)}</td>
                <td className="p-3 font-mono text-xs">
                  {log.user?.identifier || "Système"}
                </td>
                <td className="p-3 font-mono text-xs font-medium">{log.action}</td>
                <td className="p-3 text-xs">
                  {log.entity} {log.entityId ? `(${log.entityId.slice(0, 8)}...)` : ""}
                </td>
                <td className="p-3 font-mono text-xs text-slate-600 max-w-md truncate">
                  {log.details ? JSON.stringify(log.details) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {logs.length === 0 && (
          <p className="p-6 text-center text-slate-400">Aucune entrée d&apos;audit.</p>
        )}
      </div>
    </div>
  );
}
