"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { TemplateField } from "@/types";

interface Props {
  templateId: string;
  templateSlug: string;
  templateName: string;
  fields: TemplateField[];
}

export function EditorForm({
  templateId,
  templateSlug,
  templateName,
  fields,
}: Props) {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    fields.forEach((f) => (init[f.key] = ""));
    return init;
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState<{ documentId: string; title: string } | null>(
    null
  );

  function update(key: string, value: string) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/documents/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId,
          fieldValues: values,
          title: `${templateName} — ${new Date().toLocaleDateString("fr-FR")}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur de génération");
      setSuccess({ documentId: data.document.id, title: data.document.title });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    return (
      <div className="text-center py-8">
        <div className="text-green-700 text-lg font-medium mb-2">
          Document généré avec succès
        </div>
        <p className="text-sm text-archive-600 mb-6">{success.title}</p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <a
            href={`/api/documents/${success.documentId}/download`}
            className="btn-primary"
            target="_blank"
            rel="noopener noreferrer"
          >
            Télécharger le PDF
          </a>
          <button
            onClick={() => setSuccess(null)}
            className="btn-secondary"
          >
            Générer un autre document
          </button>
          <button
            onClick={() => router.push("/mon-compte/documents")}
            className="btn-secondary"
          >
            Voir mes documents
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleGenerate} className="space-y-5">
      {error && (
        <div className="bg-red-50 text-red-700 text-sm p-3 rounded-lg">{error}</div>
      )}

      {fields.length === 0 && (
        <p className="text-sm text-archive-500">
          Ce template n'a pas encore de champs configurés. Contactez l'administrateur.
        </p>
      )}

      {fields.map((field) => (
        <div key={field.key}>
          <label className="label">
            {field.label}
            {field.required && <span className="text-red-500"> *</span>}
          </label>
          {field.type === "textarea" ? (
            <textarea
              className="input"
              rows={3}
              required={field.required}
              placeholder={field.placeholder}
              value={values[field.key] || ""}
              onChange={(e) => update(field.key, e.target.value)}
            />
          ) : field.type === "select" && field.options ? (
            <select
              className="input"
              required={field.required}
              value={values[field.key] || ""}
              onChange={(e) => update(field.key, e.target.value)}
            >
              <option value="">— Choisir —</option>
              {field.options.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          ) : (
            <input
              className="input"
              type={field.type === "number" ? "number" : field.type === "date" ? "date" : "text"}
              required={field.required}
              placeholder={field.placeholder}
              value={values[field.key] || ""}
              onChange={(e) => update(field.key, e.target.value)}
            />
          )}
        </div>
      ))}

      <div className="pt-4 flex gap-3">
        <button type="submit" disabled={loading || fields.length === 0} className="btn-primary">
          {loading ? "Génération en cours..." : "Générer le PDF"}
        </button>
      </div>
    </form>
  );
}
