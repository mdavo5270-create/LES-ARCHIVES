"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function VipLoginForm({ slug }: { slug: string }) {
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
    <>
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
    </>
  );
}
