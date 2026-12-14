"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Item = {
  id: string;
  title: string;
  status: "PENDING" | "ACCEPTED" | "REJECTED";
  createdAt: string;
};

const STATUS: Record<Item["status"], string> = {
  PENDING: "En examen",
  ACCEPTED: "Publié — 100 crédits + accès gratuit",
  REJECTED: "Non retenu",
};

export default function ProposerPage() {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);

  async function load() {
    const res = await fetch("/api/proposals");
    if (res.status === 401) {
      setError("Connectez-vous pour proposer un document.");
      return;
    }
    const data = await res.json();
    setItems(data.items || []);
  }

  useEffect(() => {
    void load();
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setError("Ajoutez le fichier du document.");
      return;
    }
    setLoading(true);
    setError("");
    setInfo("");
    try {
      const body = new FormData();
      body.set("title", title);
      body.set("description", description);
      body.set("file", file);
      const res = await fetch("/api/proposals", { method: "POST", body });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur");
      setTitle("");
      setDescription("");
      setFile(null);
      setInfo(
        "Demande envoyée. Si l'équipe publie votre document, vous recevez 100 crédits et l'accès définitif gratuit à ce modèle."
      );
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-10">
      <Link href="/mon-compte" className="btn-back mb-4">
        ← Mon compte
      </Link>
      <h1 className="text-2xl font-serif mb-2">Proposer un document</h1>
      <p className="text-sm text-archive-700 mb-6">
        Vous avez un modèle utile (contrat, quittance, attestation, courrier) ? Envoyez-le.
        S'il est ajouté au catalogue, vous recevez <strong>100 crédits</strong> et vous
        utilisez <strong>ce document gratuitement</strong>, sans dépenser de crédits.
      </p>

      {error && <div className="error-banner mb-4">{error}</div>}
      {info && <div className="success-banner mb-4">{info}</div>}

      <form onSubmit={submit} className="card p-6 space-y-4">
        <div>
          <label className="label" htmlFor="prop-title">
            Nom du document
          </label>
          <input
            id="prop-title"
            className="input"
            required
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex. Contrat de stage"
          />
        </div>
        <div>
          <label className="label" htmlFor="prop-desc">
            À quoi sert-il ?
          </label>
          <textarea
            id="prop-desc"
            className="input"
            required
            rows={4}
            maxLength={2000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Qui l'utilise, quelles informations il contient..."
          />
        </div>
        <div>
          <label className="label" htmlFor="prop-file">
            Fichier (PDF, image ou DOCX, 8 Mo max)
          </label>
          <input
            id="prop-file"
            className="input"
            type="file"
            required
            accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,application/pdf"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
          />
        </div>
        <button className="btn-primary w-full" disabled={loading} type="submit">
          {loading ? "Envoi…" : "Envoyer ma proposition"}
        </button>
      </form>

      {items.length > 0 && (
        <ul className="mt-8 space-y-2">
          {items.map((item) => (
            <li key={item.id} className="card px-4 py-3 text-sm flex justify-between gap-3">
              <span className="font-medium">{item.title}</span>
              <span className="text-archive-600 shrink-0">{STATUS[item.status]}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
