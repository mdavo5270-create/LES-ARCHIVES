"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, ArrowUp, ArrowDown } from "lucide-react";
import type { TemplateField, TemplateLayout } from "@/types";

interface CategoryOption {
  id: string;
  name: string;
}

interface InitialTemplate {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  keywords: string | null;
  categoryId: string;
  imageUrl: string | null;
  originalFileKey: string;
  temporaryPrice: number;
  temporaryMaxGenerations?: number | null;
  pack2Price?: number | null;
  pack2MaxGenerations?: number | null;
  permanentPrice: number;
  isPublished: boolean;
  isVisible: boolean;
  order: number;
  fields: TemplateField[];
  layout?: TemplateLayout | null;
}

interface Props {
  categories: CategoryOption[];
  initial?: InitialTemplate;
}

function makeSlug(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export function TemplateForm({ categories, initial }: Props) {
  const router = useRouter();
  const isEdit = Boolean(initial);

  const [name, setName] = useState(initial?.name || "");
  const [slug, setSlug] = useState(initial?.slug || "");
  const [slugTouched, setSlugTouched] = useState(Boolean(initial));
  const [description, setDescription] = useState(initial?.description || "");
  const [keywords, setKeywords] = useState(initial?.keywords || "");
  const [categoryId, setCategoryId] = useState(
    initial?.categoryId || categories[0]?.id || ""
  );
  const [temporaryPrice, setTemporaryPrice] = useState(
    String(initial?.temporaryPrice ?? 5)
  );
  const [temporaryMaxGenerations, setTemporaryMaxGenerations] = useState(
    initial?.temporaryMaxGenerations ? String(initial.temporaryMaxGenerations) : ""
  );
  const [pack2Price, setPack2Price] = useState(
    initial?.pack2Price ? String(initial.pack2Price) : ""
  );
  const [pack2MaxGenerations, setPack2MaxGenerations] = useState(
    initial?.pack2MaxGenerations ? String(initial.pack2MaxGenerations) : ""
  );
  const [permanentPrice, setPermanentPrice] = useState(
    String(initial?.permanentPrice ?? 30)
  );
  const [order, setOrder] = useState(String(initial?.order ?? 0));
  const [isPublished, setIsPublished] = useState(initial?.isPublished ?? true);
  const [isVisible, setIsVisible] = useState(initial?.isVisible ?? true);
  const [imageUrl, setImageUrl] = useState(initial?.imageUrl || "");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [originalFile, setOriginalFile] = useState<File | null>(null);

  const [fields, setFields] = useState<TemplateField[]>(
    initial?.fields?.length
      ? initial.fields
      : [{ key: "nom_complet", label: "Nom complet", type: "text", required: true }]
  );

  const [layout, setLayout] = useState<TemplateLayout>(
    initial?.layout || {
      headerTitle: "",
      headerSubtitle: "",
      referencePrefix: "ARC",
      bodyTemplate: "",
      footerText: "",
      showSignature: true,
      signatureLeftLabel: "Première partie",
      signatureRightLabel: "Seconde partie",
      allowCustomClauses: true,
    }
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPreview, setShowPreview] = useState(false);

  function handleNameChange(val: string) {
    setName(val);
    if (!slugTouched) {
      setSlug(makeSlug(val));
    }
  }

  function addField() {
    setFields((prev) => [
      ...prev,
      {
        key: `champ_${prev.length + 1}`,
        label: `Champ ${prev.length + 1}`,
        type: "text",
        required: false,
      },
    ]);
  }

  function updateField(index: number, patch: Partial<TemplateField>) {
    setFields((prev) => prev.map((f, i) => (i === index ? { ...f, ...patch } : f)));
  }

  function moveField(index: number, dir: -1 | 1) {
    const target = index + dir;
    if (target < 0 || target >= fields.length) return;
    const copy = [...fields];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    setFields(copy);
  }

  function removeField(index: number) {
    setFields((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("name", name);
      fd.append("slug", slug || makeSlug(name));
      fd.append("description", description);
      fd.append("keywords", keywords);
      fd.append("categoryId", categoryId);
      fd.append("temporaryPrice", temporaryPrice);
      fd.append("temporaryMaxGenerations", temporaryMaxGenerations);
      fd.append("pack2Price", pack2Price);
      fd.append("pack2MaxGenerations", pack2MaxGenerations);
      fd.append("permanentPrice", permanentPrice);
      fd.append("order", order);
      fd.append("isPublished", String(isPublished));
      fd.append("isVisible", String(isVisible));
      fd.append("imageUrl", imageUrl);
      fd.append("fields", JSON.stringify(fields));
      fd.append("layout", JSON.stringify(layout));
      if (imageFile) fd.append("imageFile", imageFile);
      if (originalFile) fd.append("originalFile", originalFile);

      const url = isEdit
        ? `/api/admin/templates/${initial!.id}`
        : "/api/admin/templates";
      const res = await fetch(url, {
        method: isEdit ? "PATCH" : "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur d'enregistrement");
      router.push("/vault-9k4m7x2p8q3z/templates");
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete() {
    if (!initial) return;
    if (!confirm("Supprimer ou archiver ce template ?")) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/templates/${initial.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur");
      if (data.message) alert(data.message);
      router.push("/vault-9k4m7x2p8q3z/templates");
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      {error && (
        <div className="bg-red-50 text-red-700 text-sm p-3 rounded-lg">{error}</div>
      )}

      <div className="card p-6 space-y-4">
        <h2 className="font-semibold text-lg">Informations générales</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="label">Nom du template *</label>
            <input
              className="input"
              required
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
            />
          </div>
          <div>
            <label className="label">Slug URL *</label>
            <input
              className="input font-mono text-sm"
              required
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(e.target.value);
              }}
            />
          </div>
          <div>
            <label className="label">Catégorie *</label>
            <select
              className="input"
              required
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Mots-clés de recherche</label>
            <input
              className="input"
              placeholder="Ex: bail, loyer, logement, appartement"
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label className="label">Description</label>
          <textarea
            className="input"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="label">Prix Pack 1 / 24h (crédits) *</label>
            <input
              type="number"
              min={0}
              required
              className="input"
              value={temporaryPrice}
              onChange={(e) => setTemporaryPrice(e.target.value)}
            />
          </div>
          <div>
            <label className="label">Quota Pack 1 (vide = 24h illimité)</label>
            <input
              type="number"
              min={1}
              placeholder="Ex: 2 générations"
              className="input"
              value={temporaryMaxGenerations}
              onChange={(e) => setTemporaryMaxGenerations(e.target.value)}
            />
          </div>
          <div>
            <label className="label">Prix définitif (crédits) *</label>
            <input
              type="number"
              min={0}
              required
              className="input"
              value={permanentPrice}
              onChange={(e) => setPermanentPrice(e.target.value)}
            />
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="label">Prix Pack 2 (optionnel, crédits)</label>
            <input
              type="number"
              min={1}
              placeholder="Ex: 75"
              className="input"
              value={pack2Price}
              onChange={(e) => setPack2Price(e.target.value)}
            />
          </div>
          <div>
            <label className="label">Quota Pack 2 (générations)</label>
            <input
              type="number"
              min={1}
              placeholder="Ex: 10"
              className="input"
              value={pack2MaxGenerations}
              onChange={(e) => setPack2MaxGenerations(e.target.value)}
            />
          </div>
          <div>
            <label className="label">Ordre d&apos;affichage</label>
            <input
              type="number"
              className="input"
              value={order}
              onChange={(e) => setOrder(e.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6 pt-2">
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={isPublished}
              onChange={(e) => setIsPublished(e.target.checked)}
            />
            <span>Publié (achetable et utilisable)</span>
          </label>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={isVisible}
              onChange={(e) => setIsVisible(e.target.checked)}
            />
            <span>Visible dans le catalogue public</span>
          </label>
        </div>
      </div>

      {/* Fichiers */}
      <div className="card p-6 space-y-4">
        <h2 className="font-semibold text-lg">Médias &amp; fichier original privé</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="label">Image de présentation (fichier)</label>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="input py-2 text-sm"
              onChange={(e) => setImageFile(e.target.files?.[0] || null)}
            />
            <label className="label mt-2">Ou URL de l&apos;image</label>
            <input
              className="input text-sm"
              placeholder="https://... ou /api/files/images/..."
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
            />
          </div>
          <div>
            <label className="label">
              Fichier original DOCX ou PDF (stocké en privé, jamais public)
            </label>
            <input
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="input py-2 text-sm"
              onChange={(e) => setOriginalFile(e.target.files?.[0] || null)}
            />
            {initial?.originalFileKey && (
              <p className="text-xs text-archive-500 mt-2 font-mono">
                Actuel : {initial.originalFileKey}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Champs personnalisables */}
      <div className="card p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-semibold text-lg">Champs personnalisables</h2>
            <p className="text-xs text-archive-500">
              Utilisez <code>{"{{cle}}"}</code> dans le modèle de texte ci-dessous pour injecter
              chaque champ automatiquement.
            </p>
          </div>
          <button
            type="button"
            onClick={addField}
            className="btn-secondary text-xs py-1.5 px-3 inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Ajouter un champ
          </button>
        </div>

        <div className="space-y-3">
          {fields.map((field, idx) => (
            <div
              key={idx}
              className="border border-archive-200 rounded-lg p-4 bg-archive-50/50 space-y-3"
            >
              <div className="grid sm:grid-cols-4 gap-3">
                <div>
                  <label className="label text-xs">Clé technique</label>
                  <input
                    className="input text-xs font-mono py-1.5"
                    required
                    value={field.key}
                    onChange={(e) =>
                      updateField(idx, {
                        key: e.target.value.replace(/[^a-zA-Z0-9_]/g, "_"),
                      })
                    }
                  />
                </div>
                <div>
                  <label className="label text-xs">Libellé affiché</label>
                  <input
                    className="input text-xs py-1.5"
                    required
                    value={field.label}
                    onChange={(e) => updateField(idx, { label: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label text-xs">Type</label>
                  <select
                    className="input text-xs py-1.5"
                    value={field.type}
                    onChange={(e) =>
                      updateField(idx, {
                        type: e.target.value as TemplateField["type"],
                      })
                    }
                  >
                    <option value="text">Texte court</option>
                    <option value="textarea">Texte long</option>
                    <option value="number">Nombre / Montant</option>
                    <option value="date">Date</option>
                    <option value="select">Liste déroulante</option>
                    <option value="table">Tableau dynamique</option>
                    <option value="signature">Signature</option>
                  </select>
                </div>
                <div className="flex items-end justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-xs pb-2">
                    <input
                      type="checkbox"
                      checked={Boolean(field.required)}
                      onChange={(e) =>
                        updateField(idx, { required: e.target.checked })
                      }
                    />
                    Requis
                  </label>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => moveField(idx, -1)}
                      className="p-1.5 border rounded bg-white hover:bg-archive-100"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveField(idx, 1)}
                      className="p-1.5 border rounded bg-white hover:bg-archive-100"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeField(idx)}
                      className="p-1.5 border rounded bg-white text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="label text-xs">Placeholder (optionnel)</label>
                  <input
                    className="input text-xs py-1.5"
                    value={field.placeholder || ""}
                    onChange={(e) =>
                      updateField(idx, { placeholder: e.target.value })
                    }
                  />
                </div>
                {field.type === "select" && (
                  <div>
                    <label className="label text-xs">
                      Options (séparées par des virgules)
                    </label>
                    <input
                      className="input text-xs py-1.5"
                      value={(field.options || []).join(", ")}
                      onChange={(e) =>
                        updateField(idx, {
                          options: e.target.value
                            .split(",")
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                    />
                  </div>
                )}
                {field.type === "table" && (
                  <div>
                    <label className="label text-xs">
                      Colonnes (format: cle:Label, séparées par virgules)
                    </label>
                    <input
                      className="input text-xs py-1.5"
                      placeholder="designation:Désignation, quantite:Qté, prix_unitaire:Prix, total:Total"
                      value={(field.columns || [])
                        .map((c) => `${c.key}:${c.label}`)
                        .join(", ")}
                      onChange={(e) =>
                        updateField(idx, {
                          columns: e.target.value
                            .split(",")
                            .map((part) => {
                              const [k, l] = part.split(":").map((s) => s.trim());
                              if (!k) return null;
                              return { key: k, label: l || k, type: "text" as const };
                            })
                            .filter((x): x is NonNullable<typeof x> => x !== null),
                        })
                      }
                    />
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Mise en page document */}
      <div className="card p-6 space-y-4">
        <h2 className="font-semibold text-lg">Mise en page &amp; structure du PDF</h2>
        <div>
          <label className="label text-xs">Moteur de rendu PDF</label>
          <select
            className="input text-sm max-w-sm"
            value={layout.renderer || "standard"}
            onChange={(e) =>
              setLayout((l) => ({
                ...l,
                renderer:
                  e.target.value === "bcp-ticket"
                    ? "bcp-ticket"
                    : e.target.value === "wu-receipt"
                    ? "wu-receipt"
                    : e.target.value === "acte-donation"
                    ? "acte-donation"
                    : "standard",
              }))
            }
          >
            <option value="standard">Document A4 standard (LES ARCHIVES)</option>
            <option value="bcp-ticket">Ticket thermique BCP 80 mm (40 colonnes)</option>
            <option value="wu-receipt">Reçu Western Union 80 mm (bilingue EN/ES)</option>
            <option value="acte-donation">Acte de donation (A4 officiel FR)</option>
          </select>
        </div>
        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="label text-xs">Titre en-tête</label>
            <input
              className="input text-sm"
              placeholder={name || "Titre du document"}
              value={layout.headerTitle || ""}
              onChange={(e) =>
                setLayout((l) => ({ ...l, headerTitle: e.target.value }))
              }
            />
          </div>
          <div>
            <label className="label text-xs">Sous-titre en-tête</label>
            <input
              className="input text-sm"
              placeholder="Ex: République du Bénin — Document officiel"
              value={layout.headerSubtitle || ""}
              onChange={(e) =>
                setLayout((l) => ({ ...l, headerSubtitle: e.target.value }))
              }
            />
          </div>
          <div>
            <label className="label text-xs">Préfixe référence</label>
            <input
              className="input text-sm font-mono"
              placeholder="ARC"
              value={layout.referencePrefix || ""}
              onChange={(e) =>
                setLayout((l) => ({ ...l, referencePrefix: e.target.value }))
              }
            />
          </div>
        </div>

        <div>
          <label className="label text-xs">
            Modèle de texte du corps (optionnel — laissez vide pour lister automatiquement tous les champs)
          </label>
          <textarea
            className="input text-sm font-mono"
            rows={6}
            placeholder="Exemple : Entre les soussignés {{proprietaire}} et {{locataire}}, il a été convenu..."
            value={layout.bodyTemplate || ""}
            onChange={(e) =>
              setLayout((l) => ({ ...l, bodyTemplate: e.target.value }))
            }
          />
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="label text-xs">Texte pied de page</label>
            <input
              className="input text-sm"
              value={layout.footerText || ""}
              onChange={(e) =>
                setLayout((l) => ({ ...l, footerText: e.target.value }))
              }
            />
          </div>
          <div>
            <label className="label text-xs">Signature gauche</label>
            <input
              className="input text-sm"
              value={layout.signatureLeftLabel || ""}
              onChange={(e) =>
                setLayout((l) => ({ ...l, signatureLeftLabel: e.target.value }))
              }
            />
          </div>
          <div>
            <label className="label text-xs">Signature droite</label>
            <input
              className="input text-sm"
              value={layout.signatureRightLabel || ""}
              onChange={(e) =>
                setLayout((l) => ({ ...l, signatureRightLabel: e.target.value }))
              }
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6">
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={layout.showSignature !== false}
              onChange={(e) =>
                setLayout((l) => ({ ...l, showSignature: e.target.checked }))
              }
            />
            <span>Inclure le bloc signatures</span>
          </label>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={layout.allowCustomClauses !== false}
              onChange={(e) =>
                setLayout((l) => ({ ...l, allowCustomClauses: e.target.checked }))
              }
            />
            <span>Autoriser l&apos;ajout de clauses complémentaires par le client</span>
          </label>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-2">
          {isEdit && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={loading}
              className="px-4 py-2 rounded-lg bg-red-50 text-red-700 border border-red-200 text-sm hover:bg-red-100"
            >
              Supprimer / Archiver
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowPreview((p) => !p)}
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-sm hover:bg-slate-50"
          >
            {showPreview ? "Masquer l'aperçu" : "Visualiser le document"}
          </button>
        </div>
        <button type="submit" disabled={loading} className="btn-primary px-8">
          {loading
            ? "Enregistrement..."
            : isEdit
            ? "Enregistrer les modifications"
            : "Créer le template"}
        </button>
      </div>

      {showPreview && (
        <div className="bg-white border border-slate-300 rounded-xl shadow-md overflow-hidden">
          <div className="h-2 bg-slate-900" />
          <div className="h-1 bg-amber-500" />
          <div className="p-8 space-y-4 text-sm text-slate-900">
            <div className="border-b border-amber-400 pb-3">
              <h3 className="text-xl font-serif font-bold uppercase">
                {layout.headerTitle || name || "TITRE DU DOCUMENT"}
              </h3>
              {layout.headerSubtitle && (
                <p className="text-xs text-slate-500 mt-1">{layout.headerSubtitle}</p>
              )}
              <p className="text-xs text-slate-400 mt-1">
                Réf : {layout.referencePrefix || "ARC"}-{new Date().getFullYear()}-00001
              </p>
            </div>
            {layout.bodyTemplate ? (
              <div className="whitespace-pre-wrap leading-relaxed text-slate-800">
                {layout.bodyTemplate}
              </div>
            ) : (
              <div className="space-y-2">
                {fields.map((f) => (
                  <div key={f.key} className="border-b border-slate-100 pb-2">
                    <span className="text-xs font-semibold text-slate-600">{f.label} : </span>
                    <span className="text-xs font-mono text-amber-700">{`{{${f.key}}}`}</span>
                  </div>
                ))}
              </div>
            )}
            {layout.showSignature !== false && (
              <div className="grid grid-cols-2 gap-4 pt-4">
                <div className="border border-slate-200 bg-slate-50 rounded p-3 h-16 text-xs font-semibold">
                  {layout.signatureLeftLabel || "Première partie"}
                </div>
                <div className="border border-slate-200 bg-slate-50 rounded p-3 h-16 text-xs font-semibold">
                  {layout.signatureRightLabel || "Seconde partie"}
                </div>
              </div>
            )}
            <div className="pt-3 border-t border-slate-200 flex justify-between text-xs text-slate-500">
              <span>{layout.footerText || "LES ARCHIVES"}</span>
              <span>Page 1 / 1</span>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
