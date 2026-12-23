"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Account = {
  id: string;
  identifier: string;
  firstName: string;
  lastName: string;
  isBlocked: boolean;
  lastLoginAt: string | null;
  password: string | null;
};

type Site = {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  userCount: number;
  urlPath: string;
  absoluteUrl: string;
  accounts: Account[];
};

type Handoff = {
  siteName: string;
  absoluteUrl: string;
  identifier: string;
  password: string;
  firstName: string;
  lastName: string;
  text: string;
};

export function VipSitesClient({ initial }: { initial: Site[] }) {
  const router = useRouter();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const [handoff, setHandoff] = useState<Handoff | null>(null);
  const [copied, setCopied] = useState(false);

  async function createVip(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setMsg("");
    setHandoff(null);
    setCopied(false);
    try {
      const res = await fetch("/api/admin/vip-sites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ firstName, lastName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur");
      setFirstName("");
      setLastName("");
      setMsg(data.message || "VIP créé");
      setHandoff({
        siteName: data.site.name,
        absoluteUrl: data.site.absoluteUrl,
        identifier: data.account.identifier,
        password: data.account.password,
        firstName: data.account.firstName,
        lastName: data.account.lastName,
        text: data.handoff,
      });
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  async function toggleActive(site: Site) {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/vip-sites/${site.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !site.isActive }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur");
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  async function copyText(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Copie impossible — sélectionnez le texte manuellement.");
    }
  }

  return (
    <div className="space-y-8">
      {error && <div className="error-banner">{error}</div>}
      {msg && <div className="success-banner">{msg}</div>}

      <form onSubmit={createVip} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div>
          <h2 className="font-semibold text-slate-900">Nouveau client VIP</h2>
          <p className="text-xs text-slate-500 mt-1">
            Un seul formulaire : prénom + nom. Le site, le lien et le compte sont générés
            automatiquement.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="text-xs text-slate-600">
            Prénom
            <input
              className="mt-1 w-full border rounded-lg px-3 py-2.5 text-sm"
              required
              autoComplete="off"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="Jean"
            />
          </label>
          <label className="text-xs text-slate-600">
            Nom
            <input
              className="mt-1 w-full border rounded-lg px-3 py-2.5 text-sm"
              required
              autoComplete="off"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="Dupont"
            />
          </label>
        </div>
        <button
          type="submit"
          disabled={loading}
          className="px-5 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-medium disabled:opacity-50"
        >
          {loading ? "Création…" : "Créer le site + les identifiants"}
        </button>
      </form>

      {handoff && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 space-y-3">
          <h3 className="font-semibold text-amber-950">À transmettre au client</h3>
          <dl className="grid sm:grid-cols-2 gap-2 text-sm">
            <div>
              <dt className="text-xs text-amber-800">Espace</dt>
              <dd className="font-medium">{handoff.siteName}</dd>
            </div>
            <div>
              <dt className="text-xs text-amber-800">Lien</dt>
              <dd className="font-mono text-xs break-all">{handoff.absoluteUrl}</dd>
            </div>
            <div>
              <dt className="text-xs text-amber-800">Identifiant</dt>
              <dd className="font-mono font-semibold">{handoff.identifier}</dd>
            </div>
            <div>
              <dt className="text-xs text-amber-800">Mot de passe</dt>
              <dd className="font-mono font-semibold">{handoff.password}</dd>
            </div>
          </dl>
          <pre className="text-xs bg-white border border-amber-100 rounded-lg p-3 whitespace-pre-wrap font-mono text-slate-800">
            {handoff.text}
          </pre>
          <button
            type="button"
            onClick={() => copyText(handoff.text)}
            className="px-3 py-1.5 text-xs rounded-lg bg-amber-900 text-white"
          >
            {copied ? "Copié" : "Copier le message"}
          </button>
        </div>
      )}

      <div className="space-y-4">
        <h2 className="font-semibold">Sites &amp; identifiants enregistrés</h2>
        {initial.length === 0 && (
          <p className="text-sm text-slate-500">Aucun VIP pour le moment.</p>
        )}
        {initial.map((s) => (
          <article key={s.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-medium text-slate-900">{s.name}</p>
                <p className="text-xs text-slate-500 font-mono break-all">
                  {s.absoluteUrl} · {s.isActive ? "actif" : "suspendu"}
                </p>
              </div>
              <div className="flex gap-2">
                <a
                  href={s.urlPath}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 text-xs border rounded-lg"
                >
                  Ouvrir
                </a>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => toggleActive(s)}
                  className="px-3 py-1.5 text-xs border rounded-lg"
                >
                  {s.isActive ? "Suspendre" : "Réactiver"}
                </button>
              </div>
            </div>
            {s.accounts.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-slate-500 border-b">
                      <th className="py-2 pr-3">Client</th>
                      <th className="py-2 pr-3">Identifiant</th>
                      <th className="py-2 pr-3">Mot de passe</th>
                      <th className="py-2">Statut</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.accounts.map((a) => (
                      <tr key={a.id} className="border-b border-slate-100 last:border-0">
                        <td className="py-2 pr-3">
                          {a.firstName} {a.lastName}
                        </td>
                        <td className="py-2 pr-3 font-mono text-xs">{a.identifier}</td>
                        <td className="py-2 pr-3 font-mono text-xs">
                          {a.password || (
                            <span className="text-slate-400">
                              non stocké (créé avant cette mise à jour)
                            </span>
                          )}
                        </td>
                        <td className="py-2 text-xs">
                          {a.isBlocked ? "bloqué" : "actif"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
