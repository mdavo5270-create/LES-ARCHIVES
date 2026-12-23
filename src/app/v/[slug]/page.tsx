"use client";

import { useParams, useRouter } from "next/navigation";
import { useState } from "react";

export default function VipLoginPage() {
  const params = useParams();
  const slug = String(params.slug || "");
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/vip/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, identifier, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur");
      router.push(data.redirectTo || `/v/${slug}/templates`);
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-archive-50 flex items-center justify-center px-4">
      <div className="w-full max-w-md card p-8 shadow-md">
        <p className="text-xs uppercase tracking-widest text-gold-600 font-semibold mb-1">
          Espace VIP
        </p>
        <h1 className="text-2xl font-serif text-archive-950 mb-2">Connexion</h1>
        <p className="text-sm text-archive-600 mb-6">
          Accès réservé. Utilisez l&apos;identifiant et le mot de passe fournis par
          l&apos;administration. Aucune inscription, aucun paiement.
        </p>
        {error && <div className="error-banner mb-4">{error}</div>}
        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label className="label" htmlFor="vip-id">
              Identifiant
            </label>
            <input
              id="vip-id"
              className="input font-mono uppercase"
              required
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value.toUpperCase())}
            />
          </div>
          <div>
            <label className="label" htmlFor="vip-pw">
              Mot de passe
            </label>
            <input
              id="vip-pw"
              type="password"
              className="input"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <button type="submit" className="btn-primary w-full" disabled={loading}>
            {loading ? "Connexion…" : "Entrer dans l'espace VIP"}
          </button>
        </form>
      </div>
    </div>
  );
}
