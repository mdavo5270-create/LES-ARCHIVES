"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface Props {
  initial: {
    fcfaPerCredit: number;
    temporaryAccessHours: number;
    allowCustomRecharge: boolean;
    paymentInstructions: {
      provider: string;
      accountNumber: string;
      accountName: string;
      instructions: string;
    };
    identity: {
      platformName: string;
      logoUrl: string;
      faviconUrl: string;
      contactInfo: string;
    };
  };
}

export function SettingsClient({ initial }: Props) {
  const router = useRouter();
  const [platformName, setPlatformName] = useState(initial.identity.platformName);
  const [logoUrl, setLogoUrl] = useState(initial.identity.logoUrl);
  const [faviconUrl, setFaviconUrl] = useState(initial.identity.faviconUrl);
  const [contactInfo, setContactInfo] = useState(initial.identity.contactInfo);

  const [fcfaPerCredit, setFcfaPerCredit] = useState(String(initial.fcfaPerCredit));
  const [temporaryAccessHours, setTemporaryAccessHours] = useState(
    String(initial.temporaryAccessHours)
  );
  const [allowCustomRecharge, setAllowCustomRecharge] = useState(
    initial.allowCustomRecharge
  );
  const [provider, setProvider] = useState(initial.paymentInstructions.provider);
  const [accountNumber, setAccountNumber] = useState(
    initial.paymentInstructions.accountNumber
  );
  const [accountName, setAccountName] = useState(
    initial.paymentInstructions.accountName
  );
  const [instructions, setInstructions] = useState(
    initial.paymentInstructions.instructions
  );

  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setSaved(false);
    setError("");
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fcfaPerCredit: Number(fcfaPerCredit),
          temporaryAccessHours: Number(temporaryAccessHours),
          allowCustomRecharge,
          paymentInstructions: {
            provider,
            accountNumber,
            accountName,
            instructions,
          },
          identity: {
            platformName,
            logoUrl,
            faviconUrl,
            contactInfo,
          },
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Erreur");
      setSaved(true);
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white rounded-xl border border-slate-200 p-6 space-y-6 shadow-sm"
    >
      {error && (
        <div className="bg-red-50 text-red-700 text-sm p-3 rounded-lg">{error}</div>
      )}
      {saved && (
        <div className="bg-emerald-50 text-emerald-700 text-sm p-3 rounded-lg">
          Configuration enregistrée.
        </div>
      )}

      <div className="space-y-4">
        <h2 className="font-semibold text-base text-slate-900">Identité de la plateforme</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="label text-xs">Nom de la plateforme</label>
            <input
              required
              className="input text-sm"
              value={platformName}
              onChange={(e) => setPlatformName(e.target.value)}
            />
          </div>
          <div>
            <label className="label text-xs">Coordonnées</label>
            <input
              className="input text-sm"
              value={contactInfo}
              onChange={(e) => setContactInfo(e.target.value)}
            />
          </div>
          <div>
            <label className="label text-xs">URL du logo</label>
            <input
              className="input text-sm"
              value={logoUrl}
              onChange={(e) => setLogoUrl(e.target.value)}
              placeholder="https://..."
            />
          </div>
          <div>
            <label className="label text-xs">URL du favicon</label>
            <input
              className="input text-sm"
              value={faviconUrl}
              onChange={(e) => setFaviconUrl(e.target.value)}
              placeholder="https://..."
            />
          </div>
        </div>
      </div>

      <hr className="border-slate-100" />

      <div className="space-y-4">
        <h2 className="font-semibold text-base text-slate-900">Économie &amp; Accès</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="label text-xs">Taux libre (FCFA pour 1 crédit)</label>
            <input
              type="number"
              min={1}
              required
              className="input text-sm"
              value={fcfaPerCredit}
              onChange={(e) => setFcfaPerCredit(e.target.value)}
            />
          </div>
          <div>
            <label className="label text-xs">Durée d&apos;accès temporaire (heures)</label>
            <input
              type="number"
              min={1}
              max={720}
              required
              className="input text-sm"
              value={temporaryAccessHours}
              onChange={(e) => setTemporaryAccessHours(e.target.value)}
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input
            type="checkbox"
            checked={allowCustomRecharge}
            onChange={(e) => setAllowCustomRecharge(e.target.checked)}
          />
          <span>Autoriser les recharges à montant libre (en plus des packs)</span>
        </label>
      </div>

      <hr className="border-slate-100" />

      <div className="space-y-4">
        <h2 className="font-semibold text-base text-slate-900">Instructions de paiement</h2>
        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="label text-xs">Opérateur / Moyen</label>
            <input
              className="input text-sm"
              required
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
            />
          </div>
          <div>
            <label className="label text-xs">Numéro / Compte</label>
            <input
              className="input font-mono text-sm"
              required
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
            />
          </div>
          <div>
            <label className="label text-xs">Titulaire</label>
            <input
              className="input text-sm"
              required
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
            />
          </div>
        </div>
        <div>
          <label className="label text-xs">Message d&apos;instructions</label>
          <textarea
            className="input text-sm"
            rows={3}
            required
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="px-6 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
      >
        {loading ? "Enregistrement..." : "Enregistrer la configuration"}
      </button>
    </form>
  );
}
