"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface Package {
  id: string;
  amountFcfa: number;
  credits: number;
}

export default function RechargerPage() {
  const [packages, setPackages] = useState<Package[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [paymentRef, setPaymentRef] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/packages")
      .then((r) => r.json())
      .then((d) => setPackages(d.packages || []));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/recharges", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packageId: selected, paymentRef }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur");
      setSuccess(true);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16">
        <div className="card p-8 text-center">
          <h1 className="text-xl font-serif mb-4 text-green-700">Demande enregistrée</h1>
          <p className="text-sm text-archive-600 mb-6">
            Votre demande de recharge a été transmise. Un administrateur vérifiera le
            paiement et créditera votre portefeuille.
          </p>
          <Link href="/mon-compte" className="btn-primary">
            Retour au compte
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-10">
      <Link href="/mon-compte" className="text-sm text-archive-500 underline mb-4 inline-block">
        ← Retour
      </Link>
      <h1 className="text-2xl font-serif mb-6">Recharger mon portefeuille</h1>

      {error && (
        <div className="bg-red-50 text-red-700 text-sm p-3 rounded-lg mb-4">{error}</div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="grid sm:grid-cols-2 gap-3">
          {packages.map((pkg) => (
            <button
              key={pkg.id}
              type="button"
              onClick={() => setSelected(pkg.id)}
              className={`card p-4 text-left transition border-2 ${
                selected === pkg.id
                  ? "border-gold-500 bg-gold-50"
                  : "border-transparent hover:border-archive-300"
              }`}
            >
              <p className="text-lg font-semibold">{pkg.credits} crédits</p>
              <p className="text-archive-600">{pkg.amountFcfa.toLocaleString("fr-FR")} FCFA</p>
            </button>
          ))}
        </div>

        {packages.length === 0 && (
          <p className="text-sm text-archive-500">Aucun package disponible pour le moment.</p>
        )}

        <div className="card p-5 bg-archive-50">
          <h3 className="font-medium mb-2">Instructions de paiement</h3>
          <ol className="text-sm text-archive-600 space-y-1 list-decimal list-inside">
            <li>Effectuez le virement / dépôt Mobile Money vers le compte indiqué par l'administration.</li>
            <li>Notez la référence de transaction.</li>
            <li>Soumettez cette demande avec la référence.</li>
            <li>Un administrateur validera et créditera votre compte.</li>
          </ol>
          <p className="text-xs mt-3 text-archive-500">
            (Les moyens de paiement automatiques seront intégrés prochainement.)
          </p>
        </div>

        <div>
          <label className="label">Référence de transaction (optionnel)</label>
          <input
            className="input"
            value={paymentRef}
            onChange={(e) => setPaymentRef(e.target.value)}
            placeholder="Ex: TXN-123456789"
          />
        </div>

        <button
          type="submit"
          disabled={!selected || loading}
          className="btn-primary w-full"
        >
          {loading ? "Envoi..." : "Soumettre la demande de recharge"}
        </button>
      </form>
    </div>
  );
}
