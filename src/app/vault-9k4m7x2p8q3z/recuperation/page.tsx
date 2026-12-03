"use client";

import { useState } from "react";
import Link from "next/link";

export default function AdminRecuperationPage() {
  const [identifier, setIdentifier] = useState("");
  const [phone, setPhone] = useState("");
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/auth/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, phone, reason }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Erreur");
      setDone(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-8">
        <h1 className="text-xl font-serif text-white text-center mb-2">
          Récupération d&apos;accès Administrateur
        </h1>
        <p className="text-xs text-slate-400 text-center mb-6">
          Procédure sécurisée supervisée par le Super Administrateur.
        </p>

        {done ? (
          <div className="text-center space-y-4">
            <p className="text-sm text-emerald-400">
              Votre demande a été enregistrée dans le journal de sécurité.
            </p>
            <Link
              href="/vault-9k4m7x2p8q3z/connexion"
              className="inline-block px-5 py-2 rounded-full bg-amber-500 text-slate-950 text-sm font-medium hover:bg-amber-400 transition-colors"
            >
              ← Retour à la connexion
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="bg-red-500/10 border border-red-500/30 text-red-300 text-xs p-3 rounded-lg">
                {error}
              </div>
            )}
            <div>
              <label className="block text-xs text-slate-300 mb-1">
                Identifiant administrateur
              </label>
              <input
                required
                maxLength={10}
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono uppercase"
                placeholder="ARC0000001"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value.toUpperCase())}
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">
                Numéro de téléphone associé
              </label>
              <input
                required
                type="tel"
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Motif</label>
              <textarea
                rows={3}
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold text-sm"
            >
              {loading ? "Envoi..." : "Enregistrer la demande"}
            </button>
            <p className="text-center text-xs text-slate-400">
              <Link
                href="/vault-9k4m7x2p8q3z/connexion"
                className="inline-flex items-center gap-1 rounded-full border border-slate-700 px-4 py-1.5 hover:bg-slate-800 transition-colors"
              >
                ← Retour à la connexion
              </Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
