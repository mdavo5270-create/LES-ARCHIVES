"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function ApproveRechargeButton({ rechargeId }: { rechargeId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function approve() {
    if (!confirm("Valider cette recharge et créditer le portefeuille ?")) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/recharges/${rechargeId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        const d = await res.json();
        alert(d.error || "Erreur");
        return;
      }
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  async function reject() {
    const reason = prompt("Motif du rejet (visible par le client) :", "Référence introuvable ou paiement non reçu");
    if (reason === null) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/recharges/${rechargeId}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminNote: reason }),
      });
      if (!res.ok) {
        const d = await res.json();
        alert(d.error || "Erreur");
        return;
      }
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex gap-2">
      <button
        onClick={approve}
        disabled={loading}
        className="text-xs bg-green-600 text-white px-2.5 py-1 rounded hover:bg-green-700 disabled:opacity-50"
      >
        Valider
      </button>
      <button
        onClick={reject}
        disabled={loading}
        className="text-xs bg-red-100 text-red-700 px-2.5 py-1 rounded hover:bg-red-200 disabled:opacity-50"
      >
        Rejeter
      </button>
    </div>
  );
}
