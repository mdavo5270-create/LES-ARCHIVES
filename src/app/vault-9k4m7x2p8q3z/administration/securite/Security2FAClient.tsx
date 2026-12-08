"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Props = {
  initialEnabled: boolean;
  telegramLinked: boolean;
  adminIdentifier: string;
};

type LiveStatus = {
  telegramLinked: boolean;
  twoFactorEnabled: boolean;
  active: boolean;
  label: string;
  method: "telegram" | "totp" | "none";
};

export function Security2FAClient({
  initialEnabled,
  telegramLinked,
  adminIdentifier,
}: Props) {
  const router = useRouter();
  const [showTotpAdvanced, setShowTotpAdvanced] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [secret, setSecret] = useState("");
  const [otpUri, setOtpUri] = useState("");
  const [code, setCode] = useState("");
  const [live, setLive] = useState<LiveStatus>({
    telegramLinked,
    twoFactorEnabled: initialEnabled,
    active: telegramLinked || initialEnabled,
    method: telegramLinked ? "telegram" : initialEnabled ? "totp" : "none",
    label: telegramLinked
      ? "Activée (Telegram)"
      : initialEnabled
        ? "Activée (Authenticator)"
        : "Désactivée",
  });

  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/security/status", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (cancelled || !d || d.error) return;
        setLive({
          telegramLinked: Boolean(d.telegramLinked),
          twoFactorEnabled: Boolean(d.twoFactorEnabled),
          active: Boolean(d.active),
          method: d.method === "telegram" || d.method === "totp" ? d.method : "none",
          label: typeof d.label === "string" ? d.label : "Désactivée",
        });
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, []);

  async function startTotp() {
    const password = window.prompt("Mot de passe admin pour confirmer :");
    if (!password) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/security/2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Erreur");
      setSecret(d.secret);
      setOtpUri(d.otpauthUrl || d.uri || "");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  async function confirmTotp() {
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
      setSecret("");
      setOtpUri("");
      setCode("");
      setLive((s) => ({
        ...s,
        twoFactorEnabled: true,
        active: true,
        method: s.telegramLinked ? "telegram" : "totp",
        label: s.telegramLinked ? "Activée (Telegram)" : "Activée (Authenticator)",
      }));
      router.refresh();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  async function disableTotp() {
    if (!confirm("Désactiver uniquement le 2FA application (Authenticator) ?")) return;
    const password = window.prompt("Mot de passe admin :");
    if (!password) return;
    const totp = window.prompt("Code Authenticator actuel (6 chiffres) :");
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
      setLive((s) => ({
        ...s,
        twoFactorEnabled: s.telegramLinked,
        active: s.telegramLinked,
        method: s.telegramLinked ? "telegram" : "none",
        label: s.telegramLinked ? "Activée (Telegram)" : "Désactivée",
      }));
      router.refresh();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  const telegramProtects = live.telegramLinked;

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-base text-slate-900">
              Double authentification
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Un code à 6 chiffres est envoyé sur{" "}
              <strong>@LesArchivesAdminBot</strong> à chaque connexion web admin.
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-semibold ${
              live.active
                ? "bg-emerald-100 text-emerald-800"
                : "bg-amber-100 text-amber-800"
            }`}
          >
            {live.label}
          </span>
        </div>

        {telegramProtects ? (
          <div className="bg-emerald-50 border border-emerald-100 rounded-lg p-4 text-sm text-emerald-900 space-y-2">
            <p>
              Compte <code className="font-mono text-xs">{adminIdentifier}</code> lié au bot admin.
              La double authentification Telegram est <strong>activée</strong>.
            </p>
            <p className="text-xs text-emerald-800">
              Connexion : mot de passe, puis code reçu sur Telegram.
            </p>
          </div>
        ) : (
          <div className="bg-amber-50 border border-amber-100 rounded-lg p-4 text-sm text-amber-950 space-y-3">
            <p className="font-medium">Activation en 3 étapes (une seule fois) :</p>
            <ol className="list-decimal list-inside text-xs space-y-2 text-amber-900">
              <li>
                Ouvre Telegram et cherche <strong>@LesArchivesAdminBot</strong>
              </li>
              <li>
                Envoie <code className="bg-white px-1 rounded">/login {adminIdentifier}</code>
              </li>
              <li>Envoie le mot de passe admin quand le bot le demande</li>
            </ol>
            <p className="text-xs text-amber-800">
              Recharge cette page après la confirmation du bot. Le badge passe à Activée (Telegram).
            </p>
          </div>
        )}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <button
          type="button"
          onClick={() => setShowTotpAdvanced((v) => !v)}
          className="w-full flex items-center justify-between text-left"
        >
          <div>
            <h2 className="font-semibold text-sm text-slate-800">
              Option avancée : application Authenticator
            </h2>
            <p className="text-xs text-slate-500">
              Indépendant du Telegram. {live.telegramLinked ? "Le 2FA Telegram reste actif." : ""}
            </p>
          </div>
          <span className="text-xs text-slate-400">
            {showTotpAdvanced ? "Masquer" : "Afficher"}
          </span>
        </button>

        {showTotpAdvanced && (
          <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
            <span
              className={`px-3 py-1 rounded-full text-xs font-semibold ${
                live.twoFactorEnabled && live.method === "totp"
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              Authenticator {live.method === "totp" ? "activé" : "non utilisé"}
            </span>

            {error && (
              <div className="bg-red-50 text-red-700 text-xs p-3 rounded-lg">{error}</div>
            )}

            {live.method === "totp" ? (
              <button
                type="button"
                onClick={disableTotp}
                disabled={loading}
                className="px-4 py-2 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs font-medium"
              >
                Désactiver le TOTP application
              </button>
            ) : !secret ? (
              <button
                type="button"
                onClick={startTotp}
                disabled={loading}
                className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium"
              >
                {loading ? "…" : "Générer un secret Authenticator"}
              </button>
            ) : (
              <div className="space-y-3 text-xs">
                <p>
                  Secret : <code className="font-mono bg-slate-100 px-1">{secret}</code>
                </p>
                {otpUri && (
                  <p className="break-all text-slate-500">
                    URI : <code className="font-mono text-[10px]">{otpUri}</code>
                  </p>
                )}
                <input
                  className="w-full border rounded-lg px-3 py-2 font-mono text-center tracking-widest"
                  placeholder="Code 6 chiffres"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                />
                <button
                  type="button"
                  onClick={confirmTotp}
                  disabled={loading || code.length !== 6}
                  className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold"
                >
                  Confirmer TOTP
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
