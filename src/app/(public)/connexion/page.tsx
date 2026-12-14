"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function ConnexionPage() {
  const router = useRouter();
  const idBase = useId();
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
      if (!res.ok) throw new Error(data.error || "Identifiant ou mot de passe incorrect");
      router.push(data.supportOnly ? "/mon-compte/support" : "/mon-compte");
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur de connexion");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <div className="card p-8 shadow-md">
        <h1 className="text-2xl font-serif mb-2 text-center text-archive-950">
          Connexion
        </h1>
        <p className="text-center text-sm text-archive-600 mb-6">
          Accédez à votre bibliothèque et vos documents.
        </p>

        <div
          role="status"
          aria-live="assertive"
          aria-atomic="true"
          className="min-h-[1.25rem] mb-3"
        >
          {error && (
            <div className="error-banner" id={`${idBase}-error`}>
              {error}
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label className="label" htmlFor={`${idBase}-id`}>
              Identifiant
            </label>
            <input
              id={`${idBase}-id`}
              className="input font-mono uppercase"
              required
              maxLength={10}
              autoComplete="username"
              value={form.identifier}
              onChange={(e) =>
                setForm({ ...form, identifier: e.target.value.toUpperCase() })
              }
              placeholder="ARC1234567"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? `${idBase}-error` : undefined}
            />
          </div>
          <div>
            <label className="label" htmlFor={`${idBase}-pw`}>
              Mot de passe
            </label>
            <input
              id={`${idBase}-pw`}
              className="input"
              required
              type="password"
              autoComplete="current-password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              aria-invalid={Boolean(error)}
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full"
            aria-busy={loading}
          >
            {loading ? "Connexion en cours…" : "Se connecter"}
          </button>
        </form>

        <p className="text-center text-sm mt-6 text-archive-600">
          <Link href="/recuperation" className="underline hover:text-archive-950">
            Vous avez perdu l&apos;accès à votre compte ?
          </Link>
        </p>
        <p className="text-center text-sm mt-2 text-archive-600">
          Pas encore de compte ?{" "}
          <Link href="/inscription" className="text-archive-900 font-medium underline">
            Créer un compte
          </Link>
        </p>
      </div>
    </div>
  );
}
