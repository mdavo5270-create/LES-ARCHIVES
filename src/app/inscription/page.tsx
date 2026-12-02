"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function InscriptionPage() {
  const router = useRouter();
  const [form, setForm] = useState({ firstName: "", lastName: "", phone: "" });
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    identifier: string;
    password: string;
    message: string;
  } | null>(null);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur");
      setResult({
        identifier: data.user.identifier,
        password: data.password,
        message: data.message,
      });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  if (result) {
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <div className="card p-8">
          <h1 className="text-2xl font-serif mb-4 text-center text-green-700">
            Compte créé avec succès
          </h1>
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-6 text-sm">
            <p className="font-medium text-amber-800 mb-2">⚠️ Important</p>
            <p className="text-amber-700">{result.message}</p>
          </div>
          <div className="space-y-3 mb-6">
            <div>
              <span className="label">Identifiant</span>
              <div className="font-mono text-lg bg-archive-50 px-3 py-2 rounded border">
                {result.identifier}
              </div>
            </div>
            <div>
              <span className="label">Mot de passe</span>
              <div className="font-mono text-lg bg-archive-50 px-3 py-2 rounded border">
                {result.password}
              </div>
            </div>
          </div>
          <p className="text-xs text-archive-500 mb-6 text-center">
            Notez ces informations maintenant. Le mot de passe ne sera plus affiché.
          </p>
          <Link href="/mon-compte" className="btn-primary w-full text-center block">
            Accéder à mon compte
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <div className="card p-8">
        <h1 className="text-2xl font-serif mb-2 text-center">Créer mon compte</h1>
        <p className="text-sm text-archive-500 text-center mb-6">
          Un identifiant et un mot de passe seront générés automatiquement.
        </p>

        {error && (
          <div className="bg-red-50 text-red-700 text-sm p-3 rounded-lg mb-4">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label">Nom</label>
            <input
              className="input"
              required
              value={form.lastName}
              onChange={(e) => setForm({ ...form, lastName: e.target.value })}
              placeholder="ADJOVI"
            />
          </div>
          <div>
            <label className="label">Prénom</label>
            <input
              className="input"
              required
              value={form.firstName}
              onChange={(e) => setForm({ ...form, firstName: e.target.value })}
              placeholder="Jean"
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
              placeholder="+229 97 00 00 00"
            />
            <p className="text-xs text-archive-500 mt-1">
              Ce numéro doit être unique. Il servira aussi pour les notifications
              WhatsApp.
            </p>
          </div>
          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading ? "Création..." : "Créer mon compte"}
          </button>
        </form>

        <p className="text-center text-sm mt-6 text-archive-500">
          Déjà un compte ?{" "}
          <Link href="/connexion" className="text-archive-800 underline">
            Se connecter
          </Link>
        </p>
      </div>
    </div>
  );
}
