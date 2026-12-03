"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface AnnouncementItem {
  id: string;
  title: string;
  message: string;
  channel: string;
  recipientCount: number;
  createdAt: string;
}

export function AnnoncesClient({ initial }: { initial: AnnouncementItem[] }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [channel, setChannel] = useState<"IN_APP" | "TELEGRAM" | "BOTH">("IN_APP");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSent(false);
    try {
      const res = await fetch("/api/admin/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, message, channel }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Erreur");
      setTitle("");
      setMessage("");
      setSent(true);
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-8">
      <form
        onSubmit={submit}
        className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 shadow-sm"
      >
        <h2 className="font-semibold text-base text-slate-900">
          Diffuser une annonce générale
        </h2>
        {error && (
          <div className="bg-red-50 text-red-700 text-sm p-3 rounded-lg">{error}</div>
        )}
        {sent && (
          <div className="bg-emerald-50 text-emerald-700 text-sm p-3 rounded-lg">
            Annonce diffusée avec succès.
          </div>
        )}
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className="label text-xs">Titre de l&apos;annonce *</label>
            <input
              required
              className="input text-sm"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Nouveaux modèles immobiliers disponibles"
            />
          </div>
          <div>
            <label className="label text-xs">Canal de diffusion</label>
            <select
              className="input text-sm"
              value={channel}
              onChange={(e) => setChannel(e.target.value as "IN_APP" | "TELEGRAM" | "BOTH")}
            >
              <option value="IN_APP">Notifications plateforme (In-App)</option>
              <option value="TELEGRAM">Telegram uniquement</option>
              <option value="BOTH">Plateforme + Telegram</option>
            </select>
          </div>
        </div>
        <div>
          <label className="label text-xs">Message *</label>
          <textarea
            required
            rows={4}
            className="input text-sm"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="px-5 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium"
        >
          {loading ? "Envoi..." : "Envoyer l'annonce générale"}
        </button>
      </form>

      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-3 shadow-sm">
        <h2 className="font-semibold text-base text-slate-900">Historique des annonces</h2>
        {initial.length === 0 ? (
          <p className="text-sm text-slate-400">Aucune annonce publiée.</p>
        ) : (
          initial.map((a) => (
            <div key={a.id} className="border border-slate-100 rounded-lg p-4">
              <div className="flex justify-between items-center text-xs text-slate-500 mb-1">
                <span className="font-semibold text-slate-900 text-sm">{a.title}</span>
                <span>
                  {a.channel} · {a.recipientCount} destinataires ·{" "}
                  {new Date(a.createdAt).toLocaleString("fr-FR")}
                </span>
              </div>
              <p className="text-sm text-slate-700 whitespace-pre-wrap">{a.message}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
