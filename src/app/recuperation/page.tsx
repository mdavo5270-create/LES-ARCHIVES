"use client";

import { useState } from "react";
import Link from "next/link";

export default function RecuperationPage() {
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    phone: "",
    message: "",
  });
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur");
      setSuccess(true);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <div className="card p-8 text-center">
          <h1 className="text-xl font-serif mb-4 text-green-700">Demande envoyée</h1>
          <p className="text-sm text-archive-600 mb-6">
            Votre demande a été transmise au service client. Nous vérifierons votre
            identité et vous recontacterons pour réinitialiser votre accès.
          </p>
          <Link href="/connexion" className="btn-primary">
            Retour à la connexion
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <div className="card p-8">
        <h1 className="text-2xl font-serif mb-2 text-center">Récupération de compte</h1>
        <p className="text-sm text-archive-500 text-center mb-6">
          Renseignez vos informations. Le service client traitera votre demande.
        </p>

        {error && (
          <div className="bg-red-50 text-red-700 text-sm p-3 rounded-lg mb-4">{error}</div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label">Nom</label>
            <input
              className="input"
              required
              value={form.lastName}
              onChange={(e) => setForm({ ...form, lastName: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Prénom</label>
            <input
              className="input"
              required
              value={form.firstName}
              onChange={(e) => setForm({ ...form, firstName: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Numéro de téléphone</label>
            <input
              className="input"
              required
              type="tel"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Expliquez votre problème (optionnel)</label>
            <textarea
              className="input"
              rows={3}
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
            />
          </div>
          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading ? "Envoi..." : "Envoyer la demande"}
          </button>
        </form>

        <p className="text-center text-sm mt-6">
          <Link href="/connexion" className="underline text-archive-600">
            Retour à la connexion
          </Link>
        </p>
      </div>
    </div>
  );
}
