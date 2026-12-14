"use client";

import { useState } from "react";
import Link from "next/link";

export default function UserSupportPage() {
  const [category, setCategory] = useState("PAYMENT_ISSUE");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category, message }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Erreur");
      setSent(true);
      setMessage("");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-10">
      <Link href="/mon-compte" className="btn-back mb-4">
        ← Mon compte
      </Link>
      <h1 className="text-2xl font-serif mb-2">Service client &amp; Support</h1>
      <p className="text-sm text-archive-600 mb-6">
        Signalez un problème de paiement, de génération PDF, une réclamation ou posez une question.
        Un compte bloqué peut encore envoyer ce formulaire : seul le catalogue est suspendu.
      </p>

      {sent ? (
        <div className="card p-6 text-center space-y-4">
          <p className="text-green-700 font-medium">Votre demande a été transmise à notre équipe.</p>
          <button onClick={() => setSent(false)} className="btn-secondary text-sm">
            Envoyer une autre demande
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="card p-6 space-y-4">
          {error && (
            <div className="bg-red-50 text-red-700 text-sm p-3 rounded-lg">{error}</div>
          )}
          <div>
            <label className="label">Type de demande</label>
            <select
              className="input"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="PAYMENT_ISSUE">Problème de paiement / recharge</option>
              <option value="PDF_ISSUE">Problème de génération PDF</option>
              <option value="COMPLAINT">Réclamation</option>
              <option value="GENERAL">Demande générale</option>
            </select>
          </div>
          <div>
            <label className="label">Description détaillée *</label>
            <textarea
              className="input"
              rows={5}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Expliquez votre situation..."
            />
          </div>
          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading ? "Envoi..." : "Envoyer au support"}
          </button>
        </form>
      )}
    </div>
  );
}
