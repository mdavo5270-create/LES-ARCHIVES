"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Site = {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  userCount: number;
  urlPath: string;
};

type CreatedAccount = {
  identifier: string;
  password: string;
  firstName: string;
  lastName: string;
};

export function VipSitesClient({ initial }: { initial: Site[] }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const [created, setCreated] = useState<CreatedAccount[] | null>(null);
  const [accountForm, setAccountForm] = useState({
    siteId: "",
    firstName: "Client",
    lastName: "VIP",
    count: 1,
  });

  async function createSite(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setMsg("");
    try {
      const res = await fetch("/api/admin/vip-sites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, slug: slug || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur");
      setName("");
      setSlug("");
      setMsg(`Site créé : ${data.site.urlPath}`);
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

  async function createAccounts(e: React.FormEvent) {
    e.preventDefault();
    if (!accountForm.siteId) return;
    setLoading(true);
    setError("");
    setCreated(null);
    try {
      const res = await fetch(`/api/admin/vip-sites/${accountForm.siteId}/accounts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: accountForm.firstName,
          lastName: accountForm.lastName,
          count: accountForm.count,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur");
      setCreated(data.accounts);
      setMsg(data.message);
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-8">
      {error && <div className="error-banner">{error}</div>}
      {msg && <div className="success-banner">{msg}</div>}

      <form onSubmit={createSite} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
        <h2 className="font-semibold">Créer un site VIP</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="text-xs text-slate-600">
            Nom affiché
            <input
              className="mt-1 w-full border rounded-lg px-3 py-2 text-sm"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Cabinet OKO"
            />
          </label>
          <label className="text-xs text-slate-600">
            Slug URL (fixe, optionnel)
            <input
              className="mt-1 w-full border rounded-lg px-3 py-2 text-sm font-mono"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="cabinet-oko"
            />
          </label>
        </div>
        <button type="submit" disabled={loading} className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm">
          Créer le site
        </button>
      </form>

      <form onSubmit={createAccounts} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
        <h2 className="font-semibold">Créer des comptes VIP</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="text-xs text-slate-600">
            Site
            <select
              className="mt-1 w-full border rounded-lg px-3 py-2 text-sm"
              required
              value={accountForm.siteId}
              onChange={(e) => setAccountForm({ ...accountForm, siteId: e.target.value })}
            >
              <option value="">Choisir…</option>
              {initial.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.slug})
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-slate-600">
            Prénom
            <input
              className="mt-1 w-full border rounded-lg px-3 py-2 text-sm"
              required
              value={accountForm.firstName}
              onChange={(e) => setAccountForm({ ...accountForm, firstName: e.target.value })}
            />
          </label>
          <label className="text-xs text-slate-600">
            Nom
            <input
              className="mt-1 w-full border rounded-lg px-3 py-2 text-sm"
              required
              value={accountForm.lastName}
              onChange={(e) => setAccountForm({ ...accountForm, lastName: e.target.value })}
            />
          </label>
          <label className="text-xs text-slate-600">
            Nombre de comptes
            <input
              type="number"
              min={1}
              max={20}
              className="mt-1 w-full border rounded-lg px-3 py-2 text-sm"
              value={accountForm.count}
              onChange={(e) =>
                setAccountForm({ ...accountForm, count: Math.min(20, Math.max(1, Number(e.target.value) || 1)) })
              }
            />
          </label>
        </div>
        <button type="submit" disabled={loading} className="px-4 py-2 rounded-lg bg-emerald-700 text-white text-sm">
          Générer identifiants + mots de passe
        </button>
      </form>

      {created && created.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5">
          <h3 className="font-semibold text-amber-950 mb-2">À transmettre une seule fois</h3>
          <ul className="space-y-2 text-sm font-mono">
            {created.map((a) => (
              <li key={a.identifier}>
                {a.identifier} / {a.password} — {a.firstName} {a.lastName}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-3">
        <h2 className="font-semibold">Sites existants</h2>
        {initial.length === 0 && <p className="text-sm text-slate-500">Aucun site VIP.</p>}
        {initial.map((s) => (
          <article
            key={s.id}
            className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3"
          >
            <div>
              <p className="font-medium">{s.name}</p>
              <p className="text-xs text-slate-500 font-mono">
                {s.urlPath} · {s.userCount} compte(s) · {s.isActive ? "actif" : "suspendu"}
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
          </article>
        ))}
      </div>
    </div>
  );
}
