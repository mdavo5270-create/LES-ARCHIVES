"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function ConnexionPage() {
  const router = useRouter();
  const [form, setForm] = useState({ identifier: "", password: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur");
      router.push("/mon-compte");
      router.refresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <div className="card p-8">
        <h1 className="text-2xl font-serif mb-6 text-center">Connexion</h1>

        {error && (
          <div className="bg-red-50 text-red-700 text-sm p-3 rounded-lg mb-4">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label">Identifiant</label>
            <input
              className="input font-mono uppercase"
              required
              maxLength={10}
              value={form.identifier}
              onChange={(e) =>
                setForm({ ...form, identifier: e.target.value.toUpperCase() })
              }
              placeholder="ARC1234567"
            />
          </div>
          <div>
            <label className="label">Mot de passe</label>
            <input
              className="input"
              required
              type="password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </div>
          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading ? "Connexion..." : "Se connecter"}
          </button>
        </form>

        <p className="text-center text-sm mt-6 text-archive-500">
          <Link href="/recuperation" className="underline">
            Vous avez perdu l'accès à votre compte ?
          </Link>
        </p>
        <p className="text-center text-sm mt-2 text-archive-500">
          Pas encore de compte ?{" "}
          <Link href="/inscription" className="text-archive-800 underline">
            Créer un compte
          </Link>
        </p>
      </div>
    </div>
  );
}
