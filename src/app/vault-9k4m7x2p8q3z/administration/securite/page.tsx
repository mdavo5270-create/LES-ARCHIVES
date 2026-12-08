import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/utils";
import { Security2FAClient } from "./Security2FAClient";
import { AdminChangePasswordClient } from "./AdminChangePasswordClient";

export default async function AdminSecuritePage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/vault-9k4m7x2p8q3z/connexion");

  const loginLogs = await prisma.adminLoginLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 80,
  });

  const telegramLinked = Boolean(admin.telegramAdminChatId);
  const twoFaActive = telegramLinked || admin.twoFactorEnabled;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-serif text-slate-900">Sécurité &amp; Connexions</h1>
        <p className="text-xs text-slate-500 mt-1">
          Mot de passe, 2e facteur Telegram, anti-brute-force, filtrage IP optionnel.
        </p>
        <p className="text-xs mt-2">
          Statut global 2FA :{" "}
          <span
            className={
              twoFaActive
                ? "font-semibold text-emerald-700"
                : "font-semibold text-amber-700"
            }
          >
            {twoFaActive
              ? telegramLinked
                ? "Configuré (Telegram)"
                : "Configuré (Authenticator)"
              : "Non configuré"}
          </span>
        </p>
      </div>

      <AdminChangePasswordClient />

      <Security2FAClient
        initialEnabled={admin.twoFactorEnabled}
        telegramLinked={telegramLinked}
        adminIdentifier={admin.identifier}
      />

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-sm">
        <div className="p-4 border-b border-slate-100">
          <h2 className="font-semibold text-sm text-slate-900">
            Historique des connexions administrateur
          </h2>
        </div>
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left border-b bg-slate-50 text-slate-600">
              <th className="p-3">Date</th>
              <th className="p-3">Identifiant</th>
              <th className="p-3">IP</th>
              <th className="p-3">Résultat</th>
              <th className="p-3">Détail</th>
            </tr>
          </thead>
          <tbody>
            {loginLogs.map((l) => (
              <tr key={l.id} className="border-b border-slate-100">
                <td className="p-3 whitespace-nowrap">{formatDate(l.createdAt)}</td>
                <td className="p-3 font-mono">{l.identifier}</td>
                <td className="p-3 font-mono">{l.ip || "—"}</td>
                <td className="p-3">
                  <span
                    className={`px-2 py-0.5 rounded font-medium ${
                      l.success
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-red-100 text-red-700"
                    }`}
                  >
                    {l.success ? "Succès" : "Échec"}
                  </span>
                </td>
                <td className="p-3 text-slate-500">{l.reason || "Authentifié"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
