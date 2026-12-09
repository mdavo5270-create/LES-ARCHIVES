"use client";

import { Suspense, useId, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ShieldCheck, Lock } from "lucide-react";

function AdminLoginForm() {
  const router = useRouter();
  const idBase = useId();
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
      // Chaque rôle atterrit sur SON panel, pas la console partagée
      const dest =
        typeof data.redirectTo === "string" && data.redirectTo.startsWith("/vault-")
          ? data.redirectTo
          : "/vault-9k4m7x2p8q3z";
      router.push(dest);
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
          <p className="text-[11px] text-slate-500 mt-2">
            Une seule porte d'entrée. Le système ouvre ensuite le panel de ton rôle.
          </p>
        </div>

        {expired && (
          <div className="mb-4 bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs p-3 rounded-lg">
            Session expirée après une période d'inactivité. Veuillez vous reconnecter.
          </div>
        )}

        <div role="status" aria-live="assertive" aria-atomic="true" className="mb-3 min-h-[1rem]">
          {error && (
            <div className="bg-red-500/10 border border-red-500/30 text-red-200 text-xs p-3 rounded-xl" id={`${idBase}-error`}>
              {error}
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label className="block text-xs font-medium text-slate-200 mb-1.5" htmlFor={`${idBase}-id`}>
              Identifiant admin
            </label>
            <input
              id={`${idBase}-id`}
              type="text"
              required
              disabled={requires2FA}
              autoComplete="username"
              className="w-full px-3.5 py-3 rounded-xl bg-slate-950 border border-slate-700 text-white min-h-[44px] focus:outline-none focus:ring-2 focus:ring-amber-500"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value.toUpperCase())}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? `${idBase}-error` : undefined}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-200 mb-1.5" htmlFor={`${idBase}-pw`}>
              Mot de passe
            </label>
            <input
              id={`${idBase}-pw`}
              type="password"
              required
              disabled={requires2FA}
              autoComplete="current-password"
              className="w-full px-3.5 py-3 rounded-xl bg-slate-950 border border-slate-700 text-white min-h-[44px] focus:outline-none focus:ring-2 focus:ring-amber-500"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(error)}
            />
          </div>

          {requires2FA && (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-amber-300 mb-1.5" htmlFor={`${idBase}-otp`}>
                {mfaMethod === "telegram"
                  ? "Code reçu sur Telegram (6 chiffres)"
                  : "Code Authenticator (6 chiffres)"}
              </label>
              {mfaHint && (
                <p className="text-[11px] text-slate-400 leading-relaxed" id={`${idBase}-hint`}>{mfaHint}</p>
              )}
              <input
                id={`${idBase}-otp`}
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                autoFocus
                autoComplete="one-time-code"
                className="w-full px-3.5 py-3 rounded-xl bg-slate-950 border border-amber-500/60 text-white font-mono text-center tracking-widest text-lg min-h-[48px] focus:outline-none focus:ring-2 focus:ring-amber-500"
                placeholder="000000"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ""))}
                aria-describedby={mfaHint ? `${idBase}-hint` : undefined}
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            aria-busy={loading}
            className="w-full py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold text-sm transition disabled:opacity-50 inline-flex items-center justify-center gap-2 min-h-[48px]"
          >
            <Lock className="w-4 h-4" />
            {loading
              ? "Vérification..."
              : requires2FA
                ? "Valider et ouvrir mon panel"
                : "Accéder à mon espace"}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-800 text-center text-xs text-slate-400 space-y-2">
          <p>
            <Link href="/vault-9k4m7x2p8q3z/recuperation" className="hover:text-amber-300 underline">
              Récupération sécurisée du mot de passe administrateur
            </Link>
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
