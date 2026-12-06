"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ShieldCheck, Lock } from "lucide-react";

function AdminLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const expired = searchParams.get("expired") === "1";

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [requires2FA, setRequires2FA] = useState(false);
  const [mfaMethod, setMfaMethod] = useState<"telegram" | "totp" | null>(null);
  const [mfaHint, setMfaHint] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier,
          password,
          ...(requires2FA
            ? mfaMethod === "telegram"
              ? { telegramOtp: totpCode }
              : { totpCode }
            : {}),
        }),
      });
      const data = await res.json();
      if ((data.requiresTelegramOtp || data.requiresTwoFactor) && !requires2FA) {
        setRequires2FA(true);
        setMfaMethod(data.method === "totp" ? "totp" : "telegram");
        setMfaHint(
          data.message ||
            (data.method === "totp"
              ? "Saisis le code de ton application Authenticator."
              : "Un code a été envoyé sur ton Telegram (bot admin).")
        );
        setLoading(false);
        return;
      }
      if (!res.ok) throw new Error(data.error || "Erreur d'authentification");
      router.push("/vault-9k4m7x2p8q3z");
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur de connexion");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-8">
        <div className="text-center mb-8">
          <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto mb-4">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-serif text-white tracking-wide">LES ARCHIVES</h1>
          <p className="text-xs uppercase tracking-widest text-amber-400 mt-1">
            Administration Privée
          </p>
        </div>

        {expired && (
          <div className="mb-4 bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs p-3 rounded-lg">
            Session expirée après une période d'inactivité. Veuillez vous reconnecter.
          </div>
        )}

        {error && (
          <div className="mb-4 bg-red-500/10 border border-red-500/30 text-red-300 text-xs p-3 rounded-lg">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Identifiant admin
            </label>
            <input
              type="text"
              required
              disabled={requires2FA}
              autoComplete="username"
              className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value.toUpperCase())}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Mot de passe
            </label>
            <input
              type="password"
              required
              disabled={requires2FA}
              autoComplete="current-password"
              className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {requires2FA && (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-amber-300 mb-1.5">
                {mfaMethod === "telegram"
                  ? "Code reçu sur Telegram (6 chiffres)"
                  : "Code Authenticator (6 chiffres)"}
              </label>
              {mfaHint && (
                <p className="text-[11px] text-slate-400 leading-relaxed">{mfaHint}</p>
              )}
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                autoFocus
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-amber-500/60 text-white font-mono text-center tracking-widest text-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                placeholder="000000"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ""))}
              />
              {mfaMethod === "telegram" && (
                <p className="text-[11px] text-slate-500">
                  Ouvre @LesArchivesAdminBot — le code expire en 5 minutes.
                </p>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold text-sm transition disabled:opacity-50 inline-flex items-center justify-center gap-2"
          >
            <Lock className="w-4 h-4" />
            {loading
              ? "Vérification..."
              : requires2FA
              ? mfaMethod === "telegram"
                ? "Valider le code Telegram"
                : "Valider le code 2FA"
              : "Accéder à l'administration"}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-800 text-center text-xs text-slate-400 space-y-2">
          <p>
            <Link href="/vault-9k4m7x2p8q3z/recuperation" className="hover:text-amber-300 underline">
              Récupération sécurisée du mot de passe administrateur
            </Link>
          </p>
          <p className="text-[11px] text-slate-500">
            Toutes les tentatives d'accès sont journalisées et limitées.
            {" "}
            2e facteur : code Telegram si le bot admin est lié.
          </p>
        </div>
      </div>
    </div>
  );
}

export default function AdminConnexionPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-950" />}>
      <AdminLoginForm />
    </Suspense>
  );
}
