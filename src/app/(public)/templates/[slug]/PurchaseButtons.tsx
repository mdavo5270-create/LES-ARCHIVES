"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface Props {
  templateId: string;
  templateSlug: string;
  temporaryPrice: number;
  temporaryMaxGenerations?: number | null;
  pack2Price?: number | null;
  pack2MaxGenerations?: number | null;
  permanentPrice: number;
  userCredits: number;
  hasActiveTemporary?: boolean;
}

export function PurchaseButtons({
  templateId,
  templateSlug,
  temporaryPrice,
  temporaryMaxGenerations,
  pack2Price,
  pack2MaxGenerations,
  permanentPrice,
  userCredits,
  hasActiveTemporary,
}: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState<"TEMPORARY" | "PACK2" | "PERMANENT" | null>(null);
  const [error, setError] = useState("");

  async function buy(type: "TEMPORARY" | "PACK2" | "PERMANENT") {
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

  const hasPack2 = Boolean(pack2Price && pack2MaxGenerations);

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
            : temporaryMaxGenerations
            ? `Accès limité (${temporaryMaxGenerations} PDF) — ${temporaryPrice} crédits`
            : `Accès limité — ${temporaryPrice} crédits`}
        </button>
      )}
      {!hasActiveTemporary && hasPack2 && (
        <button
          onClick={() => buy("PACK2")}
          disabled={loading !== null || userCredits < (pack2Price || 0)}
          className="btn-secondary w-full"
        >
          {loading === "PACK2"
            ? "Traitement..."
            : `Pack ${pack2MaxGenerations} PDF — ${pack2Price} crédits`}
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
          ? `Passer à l'accès définitif — ${permanentPrice} crédits`
          : `Accès définitif (bibliothèque) — ${permanentPrice} crédits`}
      </button>
      {(userCredits < temporaryPrice || userCredits < permanentPrice) && (
        <p className="text-xs text-center pt-1">
          <a href="/mon-compte/recharger" className="btn-back text-xs">
            Recharger mon portefeuille
          </a>
        </p>
      )}
    </div>
  );
}
