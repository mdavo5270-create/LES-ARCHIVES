"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface PackageRow {
  id: string;
  amountFcfa: number;
  credits: number;
  order: number;
  isActive: boolean;
}

export function TarificationClient({ initialPackages }: { initialPackages: PackageRow[] }) {
  const router = useRouter();
  const [amountFcfa, setAmountFcfa] = useState("");
  const [credits, setCredits] = useState("");
  const [order, setOrder] = useState("0");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/packages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountFcfa: Number(amountFcfa),
          credits: Number(credits),
          order: Number(order) || 0,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Erreur");
      setAmountFcfa("");
      setCredits("");
      setOrder("0");
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  async function toggleActive(pkg: PackageRow) {
    await fetch(`/api/admin/packages/${pkg.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !pkg.isActive }),
    });
    router.refresh();
  }

  async function remove(pkg: PackageRow) {
    if (!confirm("Supprimer ce pack de crédits ?")) return;
    await fetch(`/api/admin/packages/${pkg.id}`, { method: "DELETE" });
    router.refresh();
  }

  return (
    <div className="space-y-8">
      <form onSubmit={handleCreate} className="card p-5 space-y-4">
        <h2 className="font-semibold">Ajouter un pack de crédits (FCFA / Crédits)</h2>
        {error && (
          <div className="bg-red-50 text-red-700 text-sm p-3 rounded-lg">{error}</div>
        )}
        <div className="grid sm:grid-cols-3 gap-3">
          <div>
            <label className="label text-xs">Montant (FCFA) *</label>
            <input
              type="number"
              min={100}
              required
              className="input"
              placeholder="Ex: 10000"
              value={amountFcfa}
              onChange={(e) => setAmountFcfa(e.target.value)}
            />
          </div>
          <div>
            <label className="label text-xs">Crédits octroyés *</label>
            <input
              type="number"
              min={1}
              required
              className="input"
              placeholder="Ex: 100"
              value={credits}
              onChange={(e) => setCredits(e.target.value)}
            />
          </div>
          <div>
            <label className="label text-xs">Ordre</label>
            <input
              type="number"
              className="input"
              value={order}
              onChange={(e) => setOrder(e.target.value)}
            />
          </div>
        </div>
        <button type="submit" disabled={loading} className="btn-primary text-sm">
          {loading ? "Ajout..." : "Ajouter le pack"}
        </button>
      </form>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left border-b bg-archive-50">
              <th className="p-3">Montant FCFA</th>
              <th className="p-3">Crédits</th>
              <th className="p-3">Coût unitaire</th>
              <th className="p-3">Statut</th>
              <th className="p-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {initialPackages.map((p) => (
              <tr key={p.id} className="border-b border-archive-100">
                <td className="p-3 font-medium">
                  {p.amountFcfa.toLocaleString("fr-FR")} FCFA
                </td>
                <td className="p-3">{p.credits} crédits</td>
                <td className="p-3 text-archive-500">
                  {(p.amountFcfa / p.credits).toFixed(0)} FCFA / cr.
                </td>
                <td className="p-3">
                  <span
                    className={`text-xs px-2 py-0.5 rounded ${
                      p.isActive
                        ? "bg-green-100 text-green-800"
                        : "bg-archive-100 text-archive-600"
                    }`}
                  >
                    {p.isActive ? "Actif" : "Inactif"}
                  </span>
                </td>
                <td className="p-3 flex gap-2">
                  <button
                    onClick={() => toggleActive(p)}
                    className="btn-secondary text-xs py-1 px-2.5"
                  >
                    {p.isActive ? "Désactiver" : "Activer"}
                  </button>
                  <button
                    onClick={() => remove(p)}
                    className="text-xs bg-red-50 text-red-700 px-2.5 py-1 rounded hover:bg-red-100"
                  >
                    Supprimer
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
