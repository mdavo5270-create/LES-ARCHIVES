"use client";

import { useId, useState } from "react";
import Link from "next/link";

export default function InscriptionPage() {
  const idBase = useId();
  const [form, setForm] = useState({ firstName: "", lastName: "", phone: "" });
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    identifier: string;
    password: string;
    message: string;
  } | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  async function copyCredentials() {
    if (!result) return;
    const text = `Identifiant : ${result.identifier}\nMot de passe : ${result.password}`;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError("Copie automatique bloquée par le navigateur : sélectionnez vos identifiants ci-dessus.");
    }
  }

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
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur");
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
          <button
            type="button"
            onClick={copyCredentials}
            className="btn-secondary w-full mb-3"
          >
            {copied ? "Identifiants copiés ✓" : "Copier mes identifiants"}
          </button>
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
        <div role="status" aria-live="assertive" aria-atomic="true" className="mb-3">
          {error && (
            <div className="error-banner" id={`${idBase}-error`}>{error}</div>
          )}
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label" htmlFor={`${idBase}-last`}>Nom</label>
            <input id={`${idBase}-last`} className="input" required autoComplete="family-name" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor={`${idBase}-first`}>Prénom</label>
            <input id={`${idBase}-first`} className="input" required autoComplete="given-name" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor={`${idBase}-phone`}>Numéro de téléphone</label>
            <input id={`${idBase}-phone`} className="input" required type="tel" autoComplete="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+229 97 00 00 00" />
            <p className="text-xs text-archive-500 mt-1">Ce numéro doit être unique.</p>
          </div>
          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading ? "Création..." : "Créer mon compte"}
          </button>
        </form>
        <p className="text-center text-sm mt-6 text-archive-500">
          Déjà un compte ? <Link href="/connexion" className="text-archive-800 underline">Se connecter</Link>
        </p>
      </div>
    </div>
  );
}
