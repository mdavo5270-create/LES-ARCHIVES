"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface Package {
  id: string;
  amountFcfa: number;
  credits: number;
}

interface PaymentInstructions {
  provider: string;
  accountNumber: string;
  accountName: string;
  instructions: string;
}

interface RechargeRow {
  id: string;
  amountFcfa: number;
  credits: number;
  status: "PENDING" | "APPROVED" | "REJECTED";
  paymentRef: string | null;
  proofUrl: string | null;
  adminNote: string | null;
  createdAt: string;
}

export default function RechargerPage() {
  const [packages, setPackages] = useState<Package[]>([]);
  const [instructions, setInstructions] = useState<PaymentInstructions | null>(null);
  const [fcfaPerCredit, setFcfaPerCredit] = useState(100);
  const [allowCustom, setAllowCustom] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [customAmount, setCustomAmount] = useState("");
  const [paymentRef, setPaymentRef] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [history, setHistory] = useState<RechargeRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");

  async function loadData() {
    const [pkgRes, histRes] = await Promise.all([
      fetch("/api/packages"),
      fetch("/api/recharges"),
    ]);
    if (pkgRes.ok) {
      const d = await pkgRes.json();
      setPackages(d.packages || []);
      setInstructions(d.paymentInstructions || null);
      if (d.fcfaPerCredit) setFcfaPerCredit(d.fcfaPerCredit);
      if (typeof d.allowCustomRecharge === "boolean") setAllowCustom(d.allowCustomRecharge);
    }
    if (histRes.ok) {
      const h = await histRes.json();
      setHistory(h.recharges || []);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selected && !customAmount) return;
    setLoading(true);
    setError("");
    try {
      const formData = new FormData();
      if (selected && selected !== "CUSTOM") {
        formData.append("packageId", selected);
      } else if (customAmount) {
        formData.append("amountFcfa", customAmount);
      }
      if (paymentRef.trim()) formData.append("paymentRef", paymentRef.trim());
      if (proofFile) formData.append("proof", proofFile);

      const res = await fetch("/api/recharges", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur");
      setSuccess(true);
      setPaymentRef("");
      setProofFile(null);
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  const customCreditsPreview =
    customAmount && !Number.isNaN(Number(customAmount))
      ? Math.floor(Number(customAmount) / fcfaPerCredit)
      : 0;

  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      <Link href="/mon-compte" className="text-sm text-archive-500 underline mb-4 inline-block">
        ← Mon compte
      </Link>
      <h1 className="text-2xl font-serif mb-6">Recharger mon portefeuille</h1>

      {success ? (
        <div className="card p-8 text-center mb-10">
          <h2 className="text-xl font-serif mb-3 text-green-700">Demande enregistrée</h2>
          <p className="text-sm text-archive-600 mb-6">
            Votre demande de recharge a été transmise. Un administrateur vérifiera votre
            paiement et créditera votre portefeuille.
          </p>
          <div className="flex gap-3 justify-center">
            <button onClick={() => setSuccess(false)} className="btn-secondary">
              Faire une autre demande
            </button>
            <Link href="/mon-compte" className="btn-primary">
              Retour au compte
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6 mb-12">
          {error && (
            <div className="bg-red-50 text-red-700 text-sm p-3 rounded-lg">{error}</div>
          )}

          <div>
            <p className="label mb-2">1. Choisissez un pack de crédits</p>
            <div className="grid sm:grid-cols-2 gap-3">
              {packages.map((pkg) => (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => {
                    setSelected(pkg.id);
                    setCustomAmount("");
                  }}
                  className={`card p-4 text-left transition border-2 ${
                    selected === pkg.id
                      ? "border-gold-500 bg-archive-50"
                      : "border-transparent hover:border-archive-300"
                  }`}
                >
                  <p className="text-lg font-semibold">{pkg.credits} crédits</p>
                  <p className="text-archive-600">
                    {pkg.amountFcfa.toLocaleString("fr-FR")} FCFA
                  </p>
                </button>
              ))}
            </div>

            {allowCustom && (
              <div className="mt-3 card p-4">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex-1">
                    <label className="label">Ou saisissez un montant libre (FCFA)</label>
                    <input
                      type="number"
                      min={fcfaPerCredit}
                      step={fcfaPerCredit}
                      className="input"
                      placeholder={`Ex: 15000 (${fcfaPerCredit} FCFA = 1 crédit)`}
                      value={customAmount}
                      onChange={(e) => {
                        setCustomAmount(e.target.value);
                        setSelected("CUSTOM");
                      }}
                    />
                  </div>
                  {customCreditsPreview > 0 && (
                    <div className="text-right pt-5 shrink-0">
                      <span className="text-sm text-archive-500">Équivalent : </span>
                      <span className="font-semibold text-archive-900">
                        {customCreditsPreview} crédits
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="card p-5 bg-archive-50">
            <h3 className="font-medium mb-2">2. Instructions de paiement</h3>
            {instructions ? (
              <div className="text-sm text-archive-700 space-y-1.5">
                <p>
                  <strong>Moyen :</strong> {instructions.provider}
                </p>
                <p>
                  <strong>Numéro / Compte :</strong>{" "}
                  <span className="font-mono font-semibold">{instructions.accountNumber}</span> (
                  {instructions.accountName})
                </p>
                <p className="text-archive-600 pt-1">{instructions.instructions}</p>
              </div>
            ) : (
              <p className="text-sm text-archive-600">
                Effectuez le dépôt Mobile Money vers le compte indiqué par l&apos;administration, puis
                indiquez votre référence ou joignez votre justificatif.
              </p>
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="label">3. Référence de transaction</label>
              <input
                className="input"
                value={paymentRef}
                onChange={(e) => setPaymentRef(e.target.value)}
                placeholder="Ex: TXN-123456789"
              />
            </div>
            <div>
              <label className="label">Ou preuve de paiement (image / PDF)</label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                className="input py-2 text-sm"
                onChange={(e) => setProofFile(e.target.files?.[0] || null)}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={(!selected && !customAmount) || loading}
            className="btn-primary w-full"
          >
            {loading ? "Envoi en cours..." : "Soumettre la demande de recharge"}
          </button>
        </form>
      )}

      {/* Historique des recharges */}
      <div className="card p-6">
        <h2 className="font-semibold text-lg mb-4">Mes demandes de recharge</h2>
        {history.length === 0 ? (
          <p className="text-sm text-archive-500">Aucune demande pour le moment.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-archive-500 border-b">
                  <th className="pb-2">Date</th>
                  <th className="pb-2">Montant</th>
                  <th className="pb-2">Crédits</th>
                  <th className="pb-2">Réf / Preuve</th>
                  <th className="pb-2">Statut</th>
                </tr>
              </thead>
              <tbody>
                {history.map((r) => (
                  <tr key={r.id} className="border-b border-archive-100">
                    <td className="py-2 whitespace-nowrap">
                      {new Date(r.createdAt).toLocaleDateString("fr-FR")}
                    </td>
                    <td className="py-2">{r.amountFcfa.toLocaleString("fr-FR")} FCFA</td>
                    <td className="py-2">{r.credits} cr.</td>
                    <td className="py-2 text-xs">
                      <div className="font-mono">{r.paymentRef || "—"}</div>
                      {r.proofUrl && (
                        <a
                          href={`/api/recharges/${r.id}/proof`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline text-archive-600"
                        >
                          Voir la preuve
                        </a>
                      )}
                    </td>
                    <td className="py-2">
                      <span
                        className={`text-xs px-2 py-0.5 rounded ${
                          r.status === "PENDING"
                            ? "bg-amber-100 text-amber-800"
                            : r.status === "APPROVED"
                            ? "bg-green-100 text-green-800"
                            : "bg-red-100 text-red-800"
                        }`}
                      >
                        {r.status === "PENDING"
                          ? "En attente"
                          : r.status === "APPROVED"
                          ? "Validée"
                          : "Rejetée"}
                      </span>
                      {r.adminNote && (
                        <p className="text-xs text-archive-500 mt-1">{r.adminNote}</p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
