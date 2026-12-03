"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function Security2FAClient({ initialEnabled }: { initialEnabled: boolean }) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(initialEnabled);
  const [secret, setSecret] = useState("");
  const [otpUri, setOtpUri] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function generate() {
    const password = window.prompt("Confirmez votre mot de passe administrateur :");
    if (!password) return;
    const totp = enabled ? window.prompt("Code 2FA actuel (6 chiffres) :") : "";
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/security/2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, code: totp }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Erreur");
      setSecret(d.secret);
      setOtpUri(d.otpAuthUri);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  async function enable(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/security/2fa", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Code invalide");
      setEnabled(true);
      setSecret("");
      setOtpUri("");
      setCode("");
      router.refresh();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  async function disable() {
    if (!confirm("Désactiver la double authentification 2FA sur votre compte ?")) return;
    const password = window.prompt("Confirmez votre mot de passe administrateur :");
    if (!password) return;
    const totp = window.prompt("Code 2FA actuel (6 chiffres) :");
    if (!totp) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/security/2fa", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, code: totp }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Erreur");
      setEnabled(false);
      router.refresh();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold text-base text-slate-900">
            Authentification à deux facteurs (2FA — TOTP)
          </h2>
          <p className="text-xs text-slate-500">
            Compatible Google Authenticator, Authy, Microsoft Authenticator, 1Password.
          </p>
        </div>
        <span
          className={`px-3 py-1 rounded-full text-xs font-semibold ${
            enabled
              ? "bg-emerald-100 text-emerald-800"
              : "bg-amber-100 text-amber-800"
          }`}
        >
          {enabled ? "Activée" : "Désactivée"}
        </span>
      </div>

      {error && (
        <div className="bg-red-50 text-red-700 text-xs p-3 rounded-lg">{error}</div>
      )}

      {enabled ? (
        <button
          type="button"
          onClick={disable}
          disabled={loading}
          className="px-4 py-2 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs font-medium"
        >
          Désactiver la 2FA
        </button>
      ) : !secret ? (
        <button
          type="button"
          onClick={generate}
          disabled={loading}
          className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium"
        >
          Configurer une clé 2FA
        </button>
      ) : (
        <form onSubmit={enable} className="space-y-4 border-t border-slate-100 pt-4">
          <div className="bg-slate-50 p-4 rounded-lg text-xs space-y-2">
            <p className="font-semibold text-slate-800">
              1. Ajoutez cette clé secrète dans votre application Authenticator :
            </p>
            <p className="font-mono text-sm bg-white p-2 rounded border border-slate-200 select-all">
              {secret}
            </p>
            <p className="text-slate-500 break-all">URI : {otpUri}</p>
          </div>
          <div className="flex gap-3 items-end">
            <div>
              <label className="label text-xs">2. Code à 6 chiffres généré</label>
              <input
                required
                maxLength={6}
                inputMode="numeric"
                className="input font-mono w-40 text-center"
                placeholder="000000"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
            >
              Activer la 2FA
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
