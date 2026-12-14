"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Item = {
  id: string;
  identifier: string;
  author: string;
  title: string;
  description: string;
  status: string;
  createdAt: string;
};

export function PropositionsClient({
  items,
  templates,
}: {
  items: Item[];
  templates: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [templateId, setTemplateId] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  async function act(id: string, action: "accept" | "reject") {
    setBusy(id);
    setError("");
    try {
      const res = await fetch("/api/admin/proposals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          action,
          templateId: templateId[id] || "",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur");
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setBusy("");
    }
  }

  if (items.length === 0) {
    return <p className="text-sm text-slate-500">Aucune proposition.</p>;
  }

  return (
    <div className="space-y-4">
      {error && <div className="error-banner">{error}</div>}
      {items.map((item) => (
        <article key={item.id} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap justify-between gap-2">
            <h2 className="font-semibold text-slate-900">{item.title}</h2>
            <span className="text-xs uppercase tracking-wide text-slate-500">{item.status}</span>
          </div>
          <p className="text-sm text-slate-600">{item.description}</p>
          <p className="text-xs text-slate-500">
            {item.author} · {item.identifier} · {new Date(item.createdAt).toLocaleString("fr-FR")}
          </p>
          <a
            className="text-sm underline text-slate-800"
            href={`/api/admin/proposals/${item.id}`}
          >
            Télécharger la pièce jointe
          </a>
          {item.status === "PENDING" && (
            <div className="flex flex-wrap items-end gap-2 pt-2">
              <label className="text-xs text-slate-600 flex-1 min-w-[220px]">
                Template publié à lier
                <select
                  className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  value={templateId[item.id] || ""}
                  onChange={(e) => setTemplateId({ ...templateId, [item.id]: e.target.value })}
                >
                  <option value="">Choisir…</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                disabled={busy === item.id}
                onClick={() => act(item.id, "accept")}
                className="px-4 py-2 rounded-lg bg-emerald-700 text-white text-sm"
              >
                Accepter et récompenser
              </button>
              <button
                type="button"
                disabled={busy === item.id}
                onClick={() => act(item.id, "reject")}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm"
              >
                Refuser
              </button>
            </div>
          )}
        </article>
      ))}
    </div>
  );
}
