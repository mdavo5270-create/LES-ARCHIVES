"use client";

import { useState } from "react";

export function VipPasswordForm() {
  const [currentPassword, setCurrent] = useState("");
  const [newPassword, setNew] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setOk("");
    if (newPassword !== confirm) {
      setError("La confirmation ne correspond pas.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur");
      setOk("Mot de passe mis à jour.");
      setCurrent("");
      setNew("");
      setConfirm("");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      {error && <div className="error-banner text-sm">{error}</div>}
      {ok && <div className="success-banner text-sm">{ok}</div>}
      <label className="block text-xs text-archive-600">
        Mot de passe actuel
        <input
          type="password"
          className="mt-1 input w-full"
          required
          autoComplete="current-password"
          value={currentPassword}
          onChange={(e) => setCurrent(e.target.value)}
        />
      </label>
      <label className="block text-xs text-archive-600">
        Nouveau mot de passe
        <input
          type="password"
          className="mt-1 input w-full"
          required
          minLength={8}
          autoComplete="new-password"
          value={newPassword}
          onChange={(e) => setNew(e.target.value)}
        />
      </label>
      <label className="block text-xs text-archive-600">
        Confirmer
        <input
          type="password"
          className="mt-1 input w-full"
          required
          minLength={8}
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
      </label>
      <button
        type="submit"
        disabled={loading}
        className="btn-primary w-full min-h-[44px] disabled:opacity-50"
      >
        {loading ? "Enregistrement…" : "Enregistrer le mot de passe"}
      </button>
    </form>
  );
}
