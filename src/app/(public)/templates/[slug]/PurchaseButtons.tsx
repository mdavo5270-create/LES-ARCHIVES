"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface Props {
  templateId: string;
  templateSlug: string;
  temporaryPrice: number;
  permanentPrice: number;
  userCredits: number;
  hasActiveTemporary?: boolean;
}

export function PurchaseButtons({
  templateId,
  templateSlug,
  temporaryPrice,
  permanentPrice,
  userCredits,
  hasActiveTemporary,
}: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState<"TEMPORARY" | "PERMANENT" | null>(null);
  const [error, setError] = useState("");

  async function buy(type: "TEMPORARY" | "PERMANENT") {
    setLoading(type);
    setError("");
    try {
      const res = await fetch("/api/purchases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templateId, type }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur");
      router.refresh();
      router.push(`/editeur/${data.templateSlug || templateSlug}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setLoading(null);
    }
  }

  return (
    <div className="space-y-3">
      {error && (
        <div className="bg-red-50 text-red-700 text-sm p-3 rounded-lg">{error}</div>
      )}
      <p className="text-sm text-archive-500">
        Votre solde : <strong>{userCredits} crédits</strong>
      </p>
      {!hasActiveTemporary && (
        <button
          onClick={() => buy("TEMPORARY")}
          disabled={loading !== null || userCredits < temporaryPrice}
          className="btn-secondary w-full"
        >
          {loading === "TEMPORARY"
            ? "Traitement..."
            : `Acheter 24h — ${temporaryPrice} crédits`}
        </button>
      )}
      <button
        onClick={() => buy("PERMANENT")}
        disabled={loading !== null || userCredits < permanentPrice}
        className={hasActiveTemporary ? "btn-gold w-full" : "btn-primary w-full"}
      >
        {loading === "PERMANENT"
          ? "Traitement..."
          : hasActiveTemporary
          ? `Passer à l'achat définitif — ${permanentPrice} crédits`
          : `Acheter définitivement — ${permanentPrice} crédits`}
      </button>
      {(userCredits < temporaryPrice || userCredits < permanentPrice) && (
        <p className="text-xs text-center">
          <a href="/mon-compte/recharger" className="underline text-archive-600">
            Recharger mon portefeuille
          </a>
        </p>
      )}
    </div>
  );
}
