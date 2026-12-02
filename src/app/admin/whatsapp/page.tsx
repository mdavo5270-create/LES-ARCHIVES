import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { whatsAppStatus } from "@/lib/whatsapp";

export default async function AdminWhatsAppPage() {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") redirect("/connexion");

  const status = whatsAppStatus();

  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      <Link href="/admin" className="text-sm text-archive-500 underline">
        Retour au tableau de bord
      </Link>
      <h1 className="text-2xl font-serif mt-3 mb-2">WhatsApp Business</h1>
      <p className="text-sm text-archive-600 mb-6">
        Les jetons ne s'affichent pas ici. Ils se règlent dans les variables
        d'environnement du serveur, jamais dans le navigateur.
      </p>

      <div
        className={`card p-5 mb-6 ${
          status.ready ? "border-green-300" : "border-amber-300"
        }`}
      >
        <p className="font-medium">
          {status.ready ? "API prête à envoyer" : "Configuration incomplète"}
        </p>
        {!status.ready && (
          <ul className="mt-2 text-sm list-disc pl-5">
            {status.missing.map((key) => (
              <li key={key}>
                <code>{key}</code>
              </li>
            ))}
          </ul>
        )}
      </div>

      <dl className="card p-5 text-sm space-y-2">
        <div className="flex justify-between gap-4">
          <dt>Version Graph</dt>
          <dd className="font-mono">{status.graphVersion}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt>Phone number ID</dt>
          <dd className="font-mono">{status.phoneNumberId || "—"}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt>WABA ID</dt>
          <dd className="font-mono">{status.wabaId || "—"}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt>Webhook</dt>
          <dd className="font-mono">{status.webhookPath}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt>Modèle bienvenue</dt>
          <dd>{status.templates.welcome ? "défini" : "texte de secours"}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt>Modèle recharge</dt>
          <dd>{status.templates.recharge ? "défini" : "texte de secours"}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt>Modèle achat</dt>
          <dd>{status.templates.purchase ? "défini" : "texte de secours"}</dd>
        </div>
      </dl>

      <p className="text-xs text-archive-500 mt-6">
        Le mot de passe n'est jamais inclus dans un message WhatsApp. Les
        notifications partent seulement si l'utilisateur a accepté
        (whatsappOptIn).
      </p>
    </div>
  );
}
