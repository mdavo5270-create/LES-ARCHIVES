"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function DocumentFlagClient({
  documentId,
  currentStatus,
}: {
  documentId: string;
  currentStatus: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function updateStatus(status: "GENERATED" | "FLAGGED" | "ARCHIVED") {
    let flagReason: string | null = null;
    if (status === "FLAGGED") {
      const r = prompt("Motif du signalement :", "Contenu signalé pour vérification");
      if (r === null) return;
      flagReason = r;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/documents/${documentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, flagReason }),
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
    <div className="flex gap-1.5">
      {currentStatus !== "FLAGGED" ? (
        <button
          onClick={() => updateStatus("FLAGGED")}
          disabled={loading}
          className="px-2 py-1 rounded bg-amber-50 text-amber-800 border border-amber-200 text-xs hover:bg-amber-100"
        >
          Signaler
        </button>
      ) : (
        <button
          onClick={() => updateStatus("GENERATED")}
          disabled={loading}
          className="px-2 py-1 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs hover:bg-emerald-100"
        >
          Lever signalement
        </button>
      )}
      {currentStatus !== "ARCHIVED" && (
        <button
          onClick={() => updateStatus("ARCHIVED")}
          disabled={loading}
          className="px-2 py-1 rounded border border-slate-300 text-xs hover:bg-slate-50"
        >
          Archiver
        </button>
      )}
    </div>
  );
}
