"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function TemplateRowActions({
  templateId,
  isPublished,
}: {
  templateId: string;
  isPublished: boolean;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function duplicate() {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/templates/${templateId}/duplicate`, {
        method: "POST",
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

  async function togglePublish() {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/templates/${templateId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPublished: !isPublished }),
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
    <div className="flex flex-wrap gap-1.5">
      <button
        type="button"
        onClick={togglePublish}
        disabled={loading}
        className="px-2 py-1 rounded border border-slate-300 text-xs hover:bg-slate-50"
      >
        {isPublished ? "Désactiver" : "Publier"}
      </button>
      <button
        type="button"
        onClick={duplicate}
        disabled={loading}
        className="px-2 py-1 rounded border border-slate-300 text-xs hover:bg-slate-50"
      >
        Dupliquer
      </button>
    </div>
  );
}
