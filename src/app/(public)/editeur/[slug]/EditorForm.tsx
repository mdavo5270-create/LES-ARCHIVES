"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, Eye, FileEdit, RotateCcw, AlertTriangle, CheckCircle2 } from "lucide-react";
import { BCP_SAMPLE, bcpTicketLines, mapFieldsToBcpTicket } from "@/lib/bcp-ticket";
import {
  WU_SAMPLE,
  formatWuMtcn,
  mapFieldsToWuReceipt,
  wuBilingualDate,
  wuBilingualTime,
  wuCollectedTotal,
  wuReceiverTotal,
} from "@/lib/wu-format";
import {
  ACTE_DONATION_SAMPLE,
  mapFieldsToActeDonation,
  acteDonationPreviewLines,
} from "@/lib/acte-donation-shared";
import type { TemplateField, TemplateLayout } from "@/types";

interface ClauseItem {
  title: string;
  content: string;
}

interface Props {
  templateId: string;
  templateSlug?: string;
  templateName: string;
  fields: TemplateField[];
  layout?: TemplateLayout | null;
  initialValues?: Record<string, string>;
  initialClauses?: ClauseItem[];
  initialTitle?: string;
  initialRemaining?: number | null;
  initialMaxGenerations?: number | null;
  vipSlug?: string;
  initialPays?: string;
}

function parseRows(raw?: string): Record<string, string>[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function EditorForm({
  templateId,
  templateSlug,
  templateName,
  fields,
  layout,
  initialValues,
  initialClauses,
  initialTitle,
  initialRemaining,
  initialMaxGenerations,
  vipSlug,
  initialPays,
}: Props) {
  const router = useRouter();
  const [title, setTitle] = useState(
    initialTitle || `${templateName} — ${new Date().toLocaleDateString("fr-FR")}`
  );
  const [values, setValues] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    if (initialPays) init.pays = initialPays;
    if (initialPays === "FR") {
      init.tribunal = "Tribunal de Première Instance de Paris";
    } else if (initialPays === "UK") {
      init.juridiction_uk = "High Court of Justice of England and Wales";
    } else if (initialPays === "FR_UK") {
      init.tribunal = "Tribunal de Première Instance de Paris";
      init.juridiction_uk = "High Court of Justice of England and Wales";
    }
    fields.forEach((f) => {
      if (initialValues && initialValues[f.key] !== undefined) {
        init[f.key] = initialValues[f.key];
      } else if (f.type === "table") {
        init[f.key] = JSON.stringify([{}]);
      } else {
        init[f.key] = f.defaultValue || "";
      }
    });
    return init;
  });
  const [clauses, setClauses] = useState<ClauseItem[]>(initialClauses || []);
  const [mobileTab, setMobileTab] = useState<"edit" | "preview">("edit");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [remaining, setRemaining] = useState<number | null>(
    initialRemaining ?? null
  );
  const [maxGenerations] = useState<number | null>(
    initialMaxGenerations ?? null
  );
  const [success, setSuccess] = useState<{ documentId: string; title: string } | null>(null);

  const isBcpTicket = layout?.renderer === "bcp-ticket";
  const isWuReceipt = layout?.renderer === "wu-receipt";
  const isActeDonation = layout?.renderer === "acte-donation";
  const signatureFields = fields.filter((f) => f.type === "signature");
  const regularFields = fields.filter((f) => f.type !== "table" && f.type !== "signature");
  const tableFields = fields.filter((f) => f.type === "table");

  function buildInitialValues(): Record<string, string> {
    const init: Record<string, string> = {};
    fields.forEach((f) => {
      if (initialValues && initialValues[f.key] !== undefined) {
        init[f.key] = initialValues[f.key];
      } else if (f.type === "table") {
        init[f.key] = JSON.stringify([{}]);
      } else {
        init[f.key] = f.defaultValue || "";
      }
    });
    return init;
  }

  function resetForNewDocument() {
    setValues(buildInitialValues());
    setClauses([]);
    setTitle(`${templateName} — ${new Date().toLocaleDateString("fr-FR")}`);
    setError("");
    setConfirmOpen(false);
    setSuccess(null);
  }

  function update(key: string, value: string) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  function updateTableCell(
    fieldKey: string,
    rowIndex: number,
    colKey: string,
    val: string
  ) {
    const rows = parseRows(values[fieldKey]);
    const next = [...rows];
    next[rowIndex] = { ...(next[rowIndex] || {}), [colKey]: val };
    update(fieldKey, JSON.stringify(next));
  }

  function addTableRow(fieldKey: string) {
    const rows = parseRows(values[fieldKey]);
    update(fieldKey, JSON.stringify([...rows, {}]));
  }

  function removeTableRow(fieldKey: string, rowIndex: number) {
    const rows = parseRows(values[fieldKey]);
    update(
      fieldKey,
      JSON.stringify(rows.filter((_, idx) => idx !== rowIndex))
    );
  }

  function addClause() {
    setClauses((prev) => [...prev, { title: "", content: "" }]);
  }

  function updateClause(index: number, patch: Partial<ClauseItem>) {
    setClauses((prev) => prev.map((c, i) => (i === index ? { ...c, ...patch } : c)));
  }

  function removeClause(index: number) {
    setClauses((prev) => prev.filter((_, i) => i !== index));
  }

  const interpolatedPreviewBody = useMemo(() => {
    if (!layout?.bodyTemplate) return null;
    let text = layout.bodyTemplate;
    for (const f of fields) {
      const val = values[f.key]?.trim() || `[${f.label}]`;
      text = text.replaceAll(`{{${f.key}}}`, val);
    }
    for (const [k, v] of Object.entries(values)) {
      if (v) text = text.replaceAll(`{{${k}}}`, v);
    }
    return text;
  }, [layout?.bodyTemplate, fields, values]);

  const bcpPreviewText = useMemo(() => {
    if (!isBcpTicket) return "";
    return bcpTicketLines(mapFieldsToBcpTicket(values)).join("\n");
  }, [isBcpTicket, values]);

  const wuPreview = useMemo(() => {
    if (!isWuReceipt) return null;
    return mapFieldsToWuReceipt(values);
  }, [isWuReceipt, values]);

  const actePreview = useMemo(() => {
    if (!isActeDonation) return null;
    return mapFieldsToActeDonation(values);
  }, [isActeDonation, values]);

  function loadBcpSample() {
    setValues((prev) => ({
      ...prev,
      date: BCP_SAMPLE.date,
      time: BCP_SAMPLE.time,
      terminal: BCP_SAMPLE.terminal,
      operation: BCP_SAMPLE.operation,
      card: BCP_SAMPLE.card,
      account1: BCP_SAMPLE.account1,
      account2: BCP_SAMPLE.account2,
      amount: BCP_SAMPLE.amount,
      beneficiary: BCP_SAMPLE.beneficiary,
      sequence: BCP_SAMPLE.sequence,
      arqc: BCP_SAMPLE.arqc,
    }));
  }

  function loadWuSample() {
    setValues((prev) => ({
      ...prev,
      mtcn: WU_SAMPLE.mtcn,
      myWu: WU_SAMPLE.myWu,
      points: WU_SAMPLE.points,
      agentName: WU_SAMPLE.agentName,
      agentStreet: WU_SAMPLE.agentStreet,
      agentCity: WU_SAMPLE.agentCity,
      payMethod: `${WU_SAMPLE.payEn}|${WU_SAMPLE.payEs}`,
      operatorId: WU_SAMPLE.operatorId,
      txnDate: WU_SAMPLE.txnDate,
      txnTime: WU_SAMPLE.txnTime,
      timezone: WU_SAMPLE.timezone,
      senderName: WU_SAMPLE.senderName,
      senderAddress: WU_SAMPLE.senderAddress,
      senderPhone: WU_SAMPLE.senderPhone,
      receiverName: WU_SAMPLE.receiverName,
      countryEn: WU_SAMPLE.countryEn,
      countryEs: WU_SAMPLE.countryEs,
      serviceEn: WU_SAMPLE.serviceEn,
      serviceEs: WU_SAMPLE.serviceEs,
      availableDate: WU_SAMPLE.availableDate,
      amount: WU_SAMPLE.amount,
      currency: WU_SAMPLE.currency,
      fee: WU_SAMPLE.fee,
      rate: WU_SAMPLE.rate,
      destCurrency: WU_SAMPLE.destCurrency,
    }));
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (isActeDonation && !(values.pays || initialPays)) {
      setError("Pays de l'acte manquant. Revenez en arrière et choisissez un pays.");
      return;
    }
    setConfirmOpen(true);
  }

  async function executeGenerate() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/documents/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId,
          fieldValues: initialPays ? { ...values, pays: initialPays } : values,
          clauses: clauses.filter((c) => c.title.trim() || c.content.trim()),
          title: title.trim() || `${templateName} — ${new Date().toLocaleDateString("fr-FR")}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur de génération");
      if (data.quota && typeof data.quota.remaining === "number") {
        setRemaining(data.quota.remaining);
      }
      setConfirmOpen(false);
      setSuccess({ documentId: data.document.id, title: data.document.title });
    } catch (err: unknown) {
      setConfirmOpen(false);
      setError(err instanceof Error ? err.message : "Erreur de génération");
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    const quotaExhausted = remaining !== null && remaining <= 0;
    return (
      <div className="card max-w-xl mx-auto p-8 text-center space-y-4">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-green-100 text-green-700 mx-auto">
          <CheckCircle2 className="w-6 h-6" />
        </div>
        <div className="text-green-700 text-xl font-serif">
          Document PDF généré avec succès
        </div>
        <p className="text-sm font-medium text-archive-800">{success.title}</p>
        <p className="text-xs text-green-700 bg-green-50 border border-green-200 rounded-full px-4 py-1.5 inline-block">
          Document définitif (non modifiable) · PDF officiel prêt sans aucun filigrane
        </p>
        {remaining !== null && maxGenerations !== null && (
          <p className="text-sm font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-4 py-2">
            {remaining > 0
              ? `Il vous reste ${remaining} document(s) à générer sur ${maxGenerations}.`
              : `Pack épuisé : 0 document restant sur ${maxGenerations}.`}
          </p>
        )}
        <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
          <a
            href={`/api/documents/${success.documentId}/download`}
            className="btn-primary"
            target="_blank"
            rel="noopener noreferrer"
          >
            Télécharger le PDF
          </a>
          {quotaExhausted && templateSlug ? (
            <button
              onClick={() => router.push(vipSlug ? `/v/${vipSlug}/templates` : `/templates/${templateSlug}`)}
              className="btn-gold"
            >
              Renouveler / Passer en définitif
            </button>
          ) : (
            <button onClick={resetForNewDocument} className="btn-secondary">
              Nouveau document vierge
            </button>
          )}
          <button
            onClick={() => router.push(vipSlug ? `/v/${vipSlug}/documents` : "/mon-compte/documents")}
            className="btn-secondary"
          >
            Mes documents
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      {/* Fenêtre de confirmation avant génération définitive */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="card max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-serif text-lg text-archive-950">
                  Confirmer la génération du PDF ?
                </h2>
                <p className="text-sm text-archive-600 mt-1">
                  Attention : <strong>un document généré est définitif et ne pourra plus être modifié</strong> après validation.
                </p>
                {remaining !== null && maxGenerations !== null && (
                  <p className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mt-3">
                    Cette action consommera 1 génération ({remaining} restante(s) → il vous restera{" "}
                    <strong>{Math.max(0, remaining - 1)}</strong> document(s) sur {maxGenerations}).
                  </p>
                )}
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2 justify-end pt-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => setConfirmOpen(false)}
                className="btn-secondary text-sm py-2 px-4"
              >
                Annuler &amp; vérifier
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={executeGenerate}
                className="btn-primary text-sm py-2 px-4"
              >
                {loading ? "Génération en cours..." : "Confirmer et générer le PDF"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile switcher */}
      <div className="flex lg:hidden gap-2 mb-4">
        <button
          type="button"
          onClick={() => setMobileTab("edit")}
          className={`flex-1 py-2 px-3 rounded-full text-sm font-medium flex items-center justify-center gap-2 ${
            mobileTab === "edit"
              ? "bg-archive-800 text-white"
              : "bg-white border border-archive-300 text-archive-700"
          }`}
        >
          <FileEdit className="w-4 h-4" /> Formulaire
        </button>
        <button
          type="button"
          onClick={() => setMobileTab("preview")}
          className={`flex-1 py-2 px-3 rounded-full text-sm font-medium flex items-center justify-center gap-2 ${
            mobileTab === "preview"
              ? "bg-archive-800 text-white"
              : "bg-white border border-archive-300 text-archive-700"
          }`}
        >
          <Eye className="w-4 h-4" /> Aperçu en direct
        </button>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Formulaire */}
        <div className={`lg:col-span-6 card p-6 ${mobileTab === "preview" ? "hidden lg:block" : ""}`}>
          <form onSubmit={handleFormSubmit} className="space-y-5">
            {error && (
              <div className="bg-red-50 text-red-700 text-sm p-3 rounded-lg">{error}</div>
            )}

            <div>
              <label className="label">Titre du document (pour votre bibliothèque)</label>
              <input
                className="input"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <hr className="border-archive-100" />

            {fields.length === 0 && (
              <p className="text-sm text-archive-500">
                Ce template n&apos;a pas encore de champs configurés. Contactez l&apos;administrateur.
              </p>
            )}

            

            {fields.map((field) => {
              if (isActeDonation && field.key === "pays") return null;
              if (field.type === "table") {
                const cols =
                  field.columns && field.columns.length > 0
                    ? field.columns
                    : [
                        { key: "designation", label: "Désignation", type: "text" as const },
                        { key: "quantite", label: "Qté", type: "number" as const },
                        { key: "prix_unitaire", label: "Prix unitaire", type: "number" as const },
                        { key: "total", label: "Total", type: "number" as const },
                      ];
                const rows = parseRows(values[field.key]);

                return (
                  <div key={field.key} className="border border-archive-200 rounded-lg p-4 bg-archive-50/50">
                    <div className="flex items-center justify-between mb-3">
                      <label className="font-medium text-sm text-archive-800">
                        {field.label}
                        {field.required && <span className="text-red-500"> *</span>}
                      </label>
                      <button
                        type="button"
                        onClick={() => addTableRow(field.key)}
                        className="text-xs btn-secondary py-1 px-2.5 inline-flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> Ajouter une ligne
                      </button>
                    </div>
                    <div className="space-y-2">
                      {rows.map((row, rIdx) => (
                        <div key={rIdx} className="flex items-center gap-2">
                          <div
                            className="grid gap-2 flex-1"
                            style={{
                              gridTemplateColumns: `repeat(${cols.length}, minmax(0, 1fr))`,
                            }}
                          >
                            {cols.map((col) => (
                              <input
                                key={col.key}
                                type={col.type === "number" ? "number" : "text"}
                                placeholder={col.label}
                                className="input text-xs py-1.5 px-2.5"
                                value={row[col.key] || ""}
                                onChange={(e) =>
                                  updateTableCell(field.key, rIdx, col.key, e.target.value)
                                }
                              />
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => removeTableRow(field.key, rIdx)}
                            className="p-1.5 text-red-500 hover:bg-red-50 rounded"
                            title="Supprimer la ligne"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                      {rows.length === 0 && (
                        <p className="text-xs text-archive-500">Aucune ligne. Cliquez sur « Ajouter une ligne ».</p>
                      )}
                    </div>
                  </div>
                );
              }

              return (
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
                      type={
                        field.type === "number"
                          ? "number"
                          : field.type === "date"
                          ? "date"
                          : "text"
                      }
                      required={field.required}
                      placeholder={
                        field.placeholder ||
                        (field.type === "signature" ? "Nom complet / Mention de signature" : undefined)
                      }
                      value={values[field.key] || ""}
                      onChange={(e) => update(field.key, e.target.value)}
                    />
                  )}
                </div>
              );
            })}

            {/* Clauses particulières */}
            {layout?.allowCustomClauses !== false && (
              <div className="border-t border-archive-200 pt-4">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <p className="text-sm font-medium text-archive-800">
                      Clauses complémentaires (optionnel)
                    </p>
                    <p className="text-xs text-archive-500">
                      Ajoutez des clauses ou notes spécifiques au document.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addClause}
                    className="btn-secondary text-xs py-1.5 px-3 inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Ajouter une clause
                  </button>
                </div>

                <div className="space-y-3">
                  {clauses.map((clause, idx) => (
                    <div key={idx} className="border border-archive-200 rounded-lg p-3 space-y-2 bg-archive-50/40">
                      <div className="flex items-center justify-between gap-2">
                        <input
                          className="input text-sm py-1.5"
                          placeholder={`Titre de la clause ${idx + 1}`}
                          value={clause.title}
                          onChange={(e) => updateClause(idx, { title: e.target.value })}
                        />
                        <button
                          type="button"
                          onClick={() => removeClause(idx)}
                          className="p-1.5 text-red-500 hover:bg-red-50 rounded shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <textarea
                        className="input text-sm"
                        rows={2}
                        placeholder="Contenu de la clause..."
                        value={clause.content}
                        onChange={(e) => updateClause(idx, { content: e.target.value })}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-2">
              <button
                type="submit"
                disabled={loading || fields.length === 0}
                className="btn-primary w-full"
              >
                {loading ? "Génération du PDF en cours..." : "Générer et enregistrer le PDF"}
              </button>
            </div>
          </form>
        </div>

        {/* Aperçu en direct */}
        <div className={`lg:col-span-6 ${mobileTab === "edit" ? "hidden lg:block" : ""}`}>
          <div className="sticky top-20">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium uppercase tracking-wider text-archive-500">
                Prévisualisation du document
              </span>
              <span className="text-xs text-archive-500">
                {isBcpTicket
                  ? "Ticket thermique 80 mm · 40 colonnes"
                  : isWuReceipt
                  ? "Ticket Western Union 80 mm · Bilingue EN/ES"
                  : "Mise en page A4"}
              </span>
            </div>

            {isWuReceipt && wuPreview ? (
              <div
                className="rounded-xl border border-archive-200 bg-[#e7e7e7] p-5 sm:p-7 space-y-4 select-none print:hidden"
                onContextMenu={(e) => e.preventDefault()}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#111111]">
                    Aperçu protégé · Les filigranes disparaissent après génération PDF
                  </span>
                  <button
                    type="button"
                    onClick={loadWuSample}
                    className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full bg-white hover:bg-neutral-50 text-[#111111] border border-neutral-300"
                  >
                    <RotateCcw className="w-3 h-3" /> Exemple WU
                  </button>
                </div>
                <div
                  className="relative mx-auto w-full max-w-[23rem] bg-white text-[#111111] p-4 shadow-[0_10px_30px_rgba(0,0,0,0.12)] overflow-hidden text-[11px] leading-[1.2]"
                  style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
                >
                  {/* Filigrane dense en petits points + mentions protégées */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none select-none absolute inset-0 z-20 flex flex-col justify-between py-3 overflow-hidden"
                    style={{
                      backgroundImage:
                        "radial-gradient(rgba(17, 17, 17, 0.22) 1.4px, transparent 1.4px), radial-gradient(rgba(17, 17, 17, 0.14) 1px, transparent 1px)",
                      backgroundSize: "12px 12px, 6px 6px",
                      backgroundPosition: "0 0, 3px 3px",
                    }}
                  >
                    {Array.from({ length: 12 }).map((_, rowIdx) => (
                      <div
                        key={rowIdx}
                        className="flex justify-around items-center -rotate-12 whitespace-nowrap text-[9px] font-bold tracking-[0.18em] text-black/25"
                      >
                        <span>••• APERÇU FILIGRANÉ •••</span>
                        <span>LES ARCHIVES</span>
                      </div>
                    ))}
                  </div>

                  <div className="relative z-10 space-y-3">
                    <div className="text-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src="/templates/wu/western-union-mark.png"
                        alt="Western Union"
                        className="w-48 h-11 mx-auto object-contain bg-[#111111]"
                      />
                      <p className="mt-2 text-sm font-bold tracking-wide">RECEIPT / RECIBO</p>
                      <p className="text-[11px] mt-1">Thank You / Gracias</p>
                    </div>

                    <div>
                      <p className="font-bold italic text-[13px] leading-tight">
                        TRACKING NUMBER (MTCN) /
                      </p>
                      <p className="font-bold italic text-[13px] leading-tight">
                        NRO. DE CONTROL DE ENVIO
                      </p>
                      <p className="font-bold italic text-[13px] mt-0.5">
                        {formatWuMtcn(wuPreview.mtcn)}
                      </p>
                      <p className="text-[10px] mt-2 uppercase">
                        FOR CUSTOMER SERVICE, PLEASE CALL/PARA
                        <br />
                        OBTENER ATENCION AL CLIENTE, LLAME
                      </p>
                      <p>1-800-325-6000</p>
                    </div>

                    <div className="space-y-0.5">
                      <p>My WU®: {wuPreview.myWu || "XXXXXXXXX"}</p>
                      <p>Total Points/Puntos totales: {wuPreview.points || "0"}</p>
                      <div className="pt-2">
                        <p>{wuPreview.agentName}</p>
                        <p>{wuPreview.agentStreet}</p>
                        <p>{wuPreview.agentCity}</p>
                      </div>
                    </div>

                    <div className="space-y-0.5">
                      <p className="text-[10.5px]">Money Transfer / Transferencia de dinero</p>
                      <p className="text-[10.5px]">
                        {wuPreview.payEn} / {wuPreview.payEs}
                      </p>
                      <p className="pt-1">
                        Operator ID/N. del Operador: {wuPreview.operatorId || "XXXX"}
                      </p>
                    </div>

                    <div className="border border-[#111111] p-1.5 space-y-2 text-[10.5px]">
                      <div>
                        <p className="text-[9.5px]">Date of Transactions/Fecha de las transacciones</p>
                        <p>{wuBilingualDate(wuPreview.txnDate) || "Month D, YYYY / Mes D, YYYY"}</p>
                      </div>
                      <div>
                        <p className="text-[9.5px]">Time of Transactions/Hora de las transacciones</p>
                        <p>{wuBilingualTime(wuPreview.txnTime, wuPreview.timezone) || "H:MM AM TZ"}</p>
                      </div>
                      <div>
                        <p>Sender / Remitente</p>
                        <p>{wuPreview.senderName || "PRENOM NOM"}</p>
                        <p className="text-[10px] uppercase">{wuPreview.senderAddress || "NUMERO RUE, VILLE"}</p>
                        <p>{wuPreview.senderPhone || "XXXXXXXXXX"}</p>
                      </div>
                      <div>
                        <p>Receiver / Destinatario</p>
                        <p>{wuPreview.receiverName || "PRENOM NOM"}</p>
                      </div>
                      <div>
                        <p className="text-[10px]">Expected Foreign Country Payout Location /</p>
                        <p className="text-[9.5px]">Localidad de pago esperado en país extranjero</p>
                        <p>
                          {wuPreview.countryEn || "…"} / {wuPreview.countryEs || "…"}
                        </p>
                      </div>
                      <div>
                        <p>Service Type / Tipo de servicio</p>
                        <p className="text-[10px]">
                          {wuPreview.serviceEn}/{wuPreview.serviceEs}
                        </p>
                      </div>
                      <div>
                        <p>Date Available in Receiver&apos;s Country /</p>
                        <p className="text-[9.5px]">Fecha de disponibilidad en el país del destinatario</p>
                        <p>{wuBilingualDate(wuPreview.availableDate) || "Month D, YYYY / Mes D, YYYY"}</p>
                      </div>

                      <div className="space-y-1 pt-1">
                        <div className="flex justify-between gap-2">
                          <span>Transfer Amount /</span>
                          <strong className="whitespace-nowrap">
                            {wuPreview.amount} {wuPreview.currency}
                          </strong>
                        </div>
                        <p className="text-[10px]">Monto de la transferencia</p>
                        <div className="flex justify-between gap-2">
                          <span>Transfer Fee / Cargo por transferencia</span>
                          <strong className="whitespace-nowrap">
                            {wuPreview.fee} {wuPreview.currency}
                          </strong>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span>Total / Total</span>
                          <strong className="whitespace-nowrap">
                            {wuCollectedTotal(wuPreview.amount, wuPreview.fee)} {wuPreview.currency}
                          </strong>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span>Exchange Rate / Tipo de cambio</span>
                          <strong className="whitespace-nowrap">{wuPreview.rate}</strong>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span>Total to Receiver / Total al destinatario</span>
                          <strong className="whitespace-nowrap">
                            {wuReceiverTotal(wuPreview.amount, wuPreview.rate)} {wuPreview.destCurrency}
                          </strong>
                        </div>
                      </div>
                    </div>

                    <div className="text-[10px] leading-snug space-y-2">
                      <p>
                        This receipt is subject to the money-transfer terms and the privacy notice
                        given at the time of the transaction. Keep it for your records.
                      </p>
                      <p>
                        Este recibo está sujeto a los términos del servicio de transferencia y al
                        aviso de privacidad entregados en el momento de la operación. Consérvelo
                        para sus registros.
                      </p>
                    </div>

                    <div className="space-y-3 pt-1 text-[10px]">
                      <div className="flex items-end justify-between gap-2">
                        <span>Customer Signature / Firma del cliente</span>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src="/templates/wu/customer-signature-demo.png"
                          alt="Customer signature"
                          className="w-16 h-6 object-contain border-b border-[#111111]"
                        />
                      </div>
                      <div className="flex items-end justify-between gap-2">
                        <span>Agent Signature / Firma del agente</span>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src="/templates/wu/agent-signature-demo.png"
                          alt="Agent signature"
                          className="w-16 h-6 object-contain border-b border-[#111111]"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : isActeDonation && actePreview ? (
              <div
                className="relative rounded-xl border-2 border-[#c4a035] bg-[#faf8f2] shadow-md overflow-hidden max-h-[75vh] overflow-y-auto select-none"
                onContextMenu={(e) => e.preventDefault()}
              >
                {/* Cadre intérieur or */}
                <div className="m-2 border border-[#d4b84a]/80 rounded-lg p-3 sm:p-5 font-serif text-archive-900">
                  {/* En-tête : emblèmes + titres */}
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <img
                      src="/templates/justice-seal.png"
                      alt=""
                      className="w-16 sm:w-20 h-auto object-contain shrink-0"
                    />
                    <div className="flex-1 text-center min-w-0 px-1">
                      {(actePreview.pays === "FR" || actePreview.pays === "FR_UK" || !actePreview.pays) && (
                        <>
                          <p className="text-[11px] sm:text-sm font-bold tracking-wide text-[#a01018]">
                            RÉPUBLIQUE FRANÇAISE
                          </p>
                          {actePreview.pays !== "FR" && (
                            <p className="text-[9px] sm:text-[11px] italic text-archive-500">FRENCH REPUBLIC</p>
                          )}
                        </>
                      )}
                      {actePreview.pays === "UK" && (
                        <p className="text-[11px] sm:text-sm font-bold tracking-wide text-[#0a1a4a]">
                          UNITED KINGDOM
                        </p>
                      )}
                      <p className="text-[9px] sm:text-[11px] text-[#1a3a6b] mt-1">
                        {actePreview.pays === "UK"
                          ? "Ministry of Justice"
                          : actePreview.pays === "FR"
                            ? "Ministère de la Justice et de la Législation"
                            : "Ministère de la Justice · Ministry of Justice"}
                      </p>
                      <div className="flex justify-center gap-3 mt-2">
                        {(actePreview.pays === "FR" || actePreview.pays === "FR_UK" || !actePreview.pays) && (
                          <span className="inline-flex h-5 w-8 overflow-hidden rounded-sm border border-archive-300 shadow-sm" title="France">
                            <span className="w-1/3 bg-[#002395]" />
                            <span className="w-1/3 bg-white" />
                            <span className="w-1/3 bg-[#ed2939]" />
                          </span>
                        )}
                        {(actePreview.pays === "UK" || actePreview.pays === "FR_UK") && (
                          <span className="inline-flex h-5 w-8 items-center justify-center rounded-sm border border-archive-300 bg-[#012169] text-[8px] text-white font-bold" title="UK">
                            UK
                          </span>
                        )}
                      </div>
                    </div>
                    <img
                      src="/templates/justice-seal.png"
                      alt=""
                      className="w-16 sm:w-20 h-auto object-contain shrink-0"
                    />
                  </div>

                  <div className="border-t border-[#c4a035]/60 my-2" />

                  <p className="text-center text-xs sm:text-sm font-semibold">
                    {actePreview.pays === "UK" ? actePreview.juridictionUk : actePreview.tribunal}
                  </p>
                  {actePreview.pays === "FR_UK" && (
                    <p className="text-center text-[10px] sm:text-xs italic text-archive-600 mt-0.5">
                      {actePreview.juridictionUk}
                    </p>
                  )}
                  <p className="text-center text-[10px] font-mono text-archive-600 mt-1">
                    {actePreview.reference}
                  </p>

                  <p className="text-center text-base sm:text-xl font-bold text-[#143a7a] mt-3 tracking-wide">
                    {actePreview.pays === "UK" ? "DEED OF DONATION" : "ACTE DE DONATION"}
                  </p>
                  {actePreview.pays === "FR_UK" && (
                    <p className="text-center text-sm italic text-[#1a4a8a]">DEED OF DONATION</p>
                  )}

                  <div className="mt-2 mb-3 py-1.5 px-2 bg-[#efe6c8] text-center text-[10px] sm:text-xs text-archive-700 rounded">
                    {actePreview.pays === "FR"
                      ? "Document officiel — République française"
                      : actePreview.pays === "UK"
                        ? "Official instrument — United Kingdom"
                        : "France · United Kingdom — Document bilingue / Bilingual"}
                  </div>

                  <div className="space-y-2 text-[11px] sm:text-[13px] leading-relaxed text-justify">
                    <p>
                      <span className="font-semibold">Avocat / Counsel :</span> {actePreview.avocatNom}
                    </p>
                    <p>
                      <span className="font-semibold">Donateur :</span> {actePreview.defuntCivilite}{" "}
                      {actePreview.defuntNom}, né(e) le {actePreview.defuntNaissance} à{" "}
                      {actePreview.defuntLieuNaissance}, {actePreview.defuntAdresse}, nationalité{" "}
                      {actePreview.defuntNationalite}.
                    </p>
                    <p>
                      <span className="font-semibold">Montant :</span> {actePreview.montantLettres} euros (
                      {actePreview.montantEuros} €) — {actePreview.banque}
                    </p>
                    <p>
                      <span className="font-semibold">Bénéficiaire :</span> {actePreview.beneficiaireCivilite}{" "}
                      {actePreview.beneficiaireNom}, né(e) le {actePreview.beneficiaireNaissance} en{" "}
                      {actePreview.beneficiaireLieuNaissance}, résidant en{" "}
                      {actePreview.beneficiaireResidence}.
                    </p>
                    <p>
                      <span className="font-semibold">Date de l&apos;acte :</span> {actePreview.dateActe}
                    </p>
                    {actePreview.articlesLoi && (
                      <p className="text-[10px] text-archive-600">
                        <span className="font-semibold">Réf. légales :</span> {actePreview.articlesLoi}
                      </p>
                    )}
                  </div>

                  <div className="mt-6 grid grid-cols-2 gap-4 text-[10px] sm:text-xs">
                    <div>
                      <div className="border-b border-archive-400 h-8 mb-1" />
                      <p className="text-archive-500 italic">Signature avocat / Counsel</p>
                    </div>
                    <div>
                      <div className="border-b border-archive-400 h-8 mb-1" />
                      <p className="text-archive-500 italic text-right">Tribunal / Court</p>
                    </div>
                  </div>
                </div>
              </div>
            ) : isBcpTicket ? (
              <div
                className="rounded-xl border border-archive-200 bg-[#e4e1db] p-5 sm:p-7 space-y-4 select-none print:hidden"
                onContextMenu={(e) => e.preventDefault()}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#14315c]">
                    Aperçu protégé · Les filigranes disparaissent après génération PDF
                  </span>
                  <button
                    type="button"
                    onClick={loadBcpSample}
                    className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full bg-white/90 hover:bg-white text-[#14315c] border border-[#d4d0c7]"
                  >
                    <RotateCcw className="w-3 h-3" /> Exemple BCP
                  </button>
                </div>
                <div
                  className="relative mx-auto max-w-[24rem] bg-[#f7f6f2] text-[#161616] px-4 py-6 shadow-[0_18px_40px_rgba(22,22,22,0.14)] overflow-hidden"
                  style={{
                    fontVariantLigatures: "none",
                    backgroundImage:
                      "radial-gradient(rgba(20, 49, 92, 0.28) 1.5px, transparent 1.5px), radial-gradient(rgba(20, 49, 92, 0.18) 1.1px, transparent 1.1px)",
                    backgroundSize: "12px 12px, 6px 6px",
                    backgroundPosition: "0 0, 3px 3px",
                  }}
                >
                  {/* Filigrane dense anti-capture */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none select-none absolute inset-0 z-20 flex flex-col justify-between py-2 overflow-hidden"
                  >
                    {Array.from({ length: 8 }).map((_, rowIdx) => (
                      <div
                        key={rowIdx}
                        className="flex justify-around items-center -rotate-12 whitespace-nowrap text-[9px] font-bold tracking-[0.18em] text-[#14315c]/30"
                      >
                        <span>••• APERÇU FILIGRANÉ •••</span>
                        <span>LES ARCHIVES</span>
                      </div>
                    ))}
                  </div>
                  <pre className="relative z-10 font-mono text-[11px] sm:text-[12px] leading-[1.6] whitespace-pre m-0">
                    {bcpPreviewText}
                  </pre>
                </div>
              </div>
            ) : (
            <div
              className="relative bg-white border border-archive-200 rounded-xl shadow-md overflow-hidden select-none print:hidden"
              onContextMenu={(e) => e.preventDefault()}
            >
              <div
                aria-hidden="true"
                className="pointer-events-none select-none absolute inset-0 z-20 flex flex-col justify-around overflow-hidden opacity-35"
                style={{
                  backgroundImage:
                    "radial-gradient(rgba(44, 34, 28, 0.22) 1.3px, transparent 1.3px)",
                  backgroundSize: "14px 14px",
                }}
              >
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="-rotate-12 text-center text-xs font-semibold tracking-[0.25em] text-archive-700/40 whitespace-nowrap"
                  >
                    ••• APERÇU FILIGRANÉ — GÉNÉREZ LE PDF POUR OBTENIR L&apos;ORIGINAL •••
                  </div>
                ))}
              </div>
              <div className="h-2 bg-archive-800" />
              <div className="h-1 bg-gold-500" />

              <div className="p-6 sm:p-8 space-y-5 text-sm text-archive-900 min-h-[540px] flex flex-col">
                <div className="border-b border-gold-400 pb-4">
                  <h2 className="text-xl font-serif font-bold uppercase tracking-wide text-archive-950">
                    {layout?.headerTitle || templateName}
                  </h2>
                  {layout?.headerSubtitle && (
                    <p className="text-xs text-archive-600 mt-1">{layout.headerSubtitle}</p>
                  )}
                  <p className="text-xs text-archive-500 mt-2">
                    Réf : {layout?.referencePrefix || "DOC"}-{new Date().getFullYear()}-XXXXX · Date :{" "}
                    {new Date().toLocaleDateString("fr-FR")}
                  </p>
                </div>

                {interpolatedPreviewBody ? (
                  <div className="whitespace-pre-wrap leading-relaxed text-archive-800">
                    {interpolatedPreviewBody}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {regularFields.map((f) => (
                      <div key={f.key} className="border-b border-archive-100 pb-2">
                        <p className="text-xs font-semibold text-archive-600">{f.label}</p>
                        <p className="text-archive-900 whitespace-pre-wrap mt-0.5">
                          {values[f.key] || <span className="text-archive-300 italic">À compléter</span>}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {tableFields.map((tf) => {
                  const cols =
                    tf.columns && tf.columns.length > 0
                      ? tf.columns
                      : [
                          { key: "designation", label: "Désignation" },
                          { key: "quantite", label: "Qté" },
                          { key: "prix_unitaire", label: "Prix unitaire" },
                          { key: "total", label: "Total" },
                        ];
                  const rows = parseRows(values[tf.key]);
                  return (
                    <div key={tf.key}>
                      <p className="font-semibold text-xs uppercase text-archive-700 mb-2">
                        {tf.label}
                      </p>
                      <table className="w-full text-xs border border-archive-200">
                        <thead className="bg-archive-800 text-white">
                          <tr>
                            {cols.map((c) => (
                              <th key={c.key} className="p-2 text-left font-medium">
                                {c.label}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map((row, rIdx) => (
                            <tr key={rIdx} className="border-t border-archive-200 odd:bg-archive-50/50">
                              {cols.map((c) => (
                                <td key={c.key} className="p-2">
                                  {row[c.key] || "—"}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                })}

                {clauses.some((c) => c.title.trim() || c.content.trim()) && (
                  <div className="pt-2 space-y-2">
                    <p className="font-semibold text-xs uppercase text-archive-700">
                      Clauses complémentaires
                    </p>
                    {clauses
                      .filter((c) => c.title.trim() || c.content.trim())
                      .map((c, idx) => (
                        <div key={idx} className="text-xs">
                          <p className="font-semibold text-archive-800">
                            {idx + 1}. {c.title || "Clause particulière"}
                          </p>
                          <p className="text-archive-700 whitespace-pre-wrap mt-0.5">{c.content}</p>
                        </div>
                      ))}
                  </div>
                )}

                {(layout?.showSignature || signatureFields.length > 0) && (
                  <div className="grid grid-cols-2 gap-4 pt-4">
                    <div className="border border-archive-200 bg-archive-50 rounded p-3 min-h-[70px]">
                      <p className="text-xs font-semibold text-archive-800">
                        {layout?.signatureLeftLabel || signatureFields[0]?.label || "Première partie"}
                      </p>
                      <p className="text-xs text-archive-600 mt-2">
                        {(signatureFields[0] && values[signatureFields[0].key]) || "Signature et cachet"}
                      </p>
                    </div>
                    <div className="border border-archive-200 bg-archive-50 rounded p-3 min-h-[70px]">
                      <p className="text-xs font-semibold text-archive-800">
                        {layout?.signatureRightLabel || signatureFields[1]?.label || "Seconde partie"}
                      </p>
                      <p className="text-xs text-archive-600 mt-2">
                        {(signatureFields[1] && values[signatureFields[1].key]) || "Lu et approuvé"}
                      </p>
                    </div>
                  </div>
                )}

                <div className="mt-auto pt-4 border-t border-archive-200 flex justify-between text-[11px] text-archive-500">
                  <span>{layout?.footerText || `LES ARCHIVES — ${title}`}</span>
                  <span>Page 1 / 1</span>
                </div>
              </div>
            </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
