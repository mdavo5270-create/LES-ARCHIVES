"use client";

import { useState } from "react";
import { Heart } from "lucide-react";

interface Props {
  templateId: string;
  initialFavorite: boolean;
  compact?: boolean;
}

export function FavoriteButton({ templateId, initialFavorite, compact }: Props) {
  const [isFavorite, setIsFavorite] = useState(initialFavorite);
  const [loading, setLoading] = useState(false);

  async function toggle(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    setLoading(true);
    try {
      const res = await fetch("/api/favorites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templateId }),
      });
      if (res.ok) {
        const data = await res.json();
        setIsFavorite(Boolean(data.isFavorite));
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={loading}
      title={isFavorite ? "Retirer des favoris" : "Ajouter aux favoris"}
      className={`inline-flex items-center gap-1.5 rounded-lg border transition ${
        compact ? "p-1.5" : "px-3 py-2 text-sm"
      } ${
        isFavorite
          ? "bg-red-50 border-red-200 text-red-600 hover:bg-red-100"
          : "bg-white border-archive-300 text-archive-600 hover:bg-archive-50"
      }`}
    >
      <Heart className={`w-4 h-4 ${isFavorite ? "fill-red-500 text-red-500" : ""}`} />
      {!compact && <span>{isFavorite ? "Dans mes favoris" : "Ajouter aux favoris"}</span>}
    </button>
  );
}
