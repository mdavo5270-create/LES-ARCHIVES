import { PDFDocument, PDFPage, PDFFont, StandardFonts, rgb } from "pdf-lib";
import { readPrivateFile } from "./storage";
import { bcpTicketPdfBytes, mapFieldsToBcpTicket } from "./bcp-ticket";
import { mapFieldsToWuReceipt, wuReceiptPdfBytes } from "./wu-receipt";
import { mapFieldsToActeDonation, acteDonationPdfBytes } from "./acte-donation";
import type { TemplateField, TemplateLayout } from "@/types";

export interface DocumentClause {
  title: string;
  content: string;
}

export interface GeneratePdfInput {
  templateName: string;
  originalFileKey?: string;
  fields: TemplateField[];
  layout?: TemplateLayout | null;
  fieldValues: Record<string, string>;
  clauses?: DocumentClause[];
  documentTitle: string;
  generatedAt?: Date;
}

const WINANSI_SPECIAL: Record<string, string> = {
  "\u202f": " ",
  "\u00a0": " ",
  "\u2009": " ",
  "\u2018": "'",
  "\u2019": "'",
  "\u201c": '"',
  "\u201d": '"',
  "\u2013": "-",
  "\u2014": "-",
  "\u2026": "...",
  "\u2022": "-",
  "\u0153": "oe",
  "\u0152": "OE",
  "\u2192": "->",
  "\u2190": "<-",
  "\u2713": "OK",
  "\u2714": "OK",
};

/**
 * Nettoie le texte pour garantir un encodage WinAnsi sans erreur dans pdf-lib.
 */
export function sanitizePdfText(input: string): string {
  if (!input) return "";
  let out = "";
  for (const ch of String(input)) {
    if (WINANSI_SPECIAL[ch] !== undefined) {
      out += WINANSI_SPECIAL[ch];
      continue;
    }
    const code = ch.charCodeAt(0);
    if (ch === "\n" || ch === "\r" || ch === "\t") {
      out += ch === "\t" ? "  " : ch;
    } else if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || ch === "€") {
      out += ch;
    } else {
      out += " ";
    }
  }
  return out;
}

function wrapText(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const cleaned = sanitizePdfText(text).replace(/\r\n/g, "\n");
  const paragraphs = cleaned.split("\n");
  const allLines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trimEnd();
    if (!trimmed) {
      allLines.push("");
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        if (current) allLines.push(current);
        // Handle single very long word
        if (font.widthOfTextAtSize(word, fontSize) > maxWidth) {
          let chunk = "";
          for (const c of word) {
            if (font.widthOfTextAtSize(chunk + c, fontSize) > maxWidth) {
              if (chunk) allLines.push(chunk);
              chunk = c;
            } else {
              chunk += c;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) allLines.push(current);
  }
  return allLines;
}

export function interpolateTemplate(
  bodyTemplate: string,
  fieldValues: Record<string, string>,
  fields: TemplateField[]
): string {
  let result = bodyTemplate;
  for (const field of fields) {
    const val = fieldValues[field.key] || "—";
    result = result.replaceAll(`{{${field.key}}}`, val);
  }
  // Replace any remaining {{key}} passed directly
  for (const [k, v] of Object.entries(fieldValues)) {
    result = result.replaceAll(`{{${k}}}`, v || "—");
  }
  return result;
}

export function parseTableRows(raw: string | undefined): Record<string, string>[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function generateDocumentPdf(input: GeneratePdfInput): Promise<Uint8Array> {
  const generatedAt = input.generatedAt || new Date();
  const layout = input.layout || {};
  if (layout.renderer === "bcp-ticket") {
    return bcpTicketPdfBytes(mapFieldsToBcpTicket(input.fieldValues || {}));
  }
  if (layout.renderer === "wu-receipt") {
    return wuReceiptPdfBytes(mapFieldsToWuReceipt(input.fieldValues || {}));
  }
  if (layout.renderer === "acte-donation") {
    return acteDonationPdfBytes(mapFieldsToActeDonation(input.fieldValues || {}));
  }
  const fields = input.fields || [];
  const clauses = (input.clauses || []).filter((c) => c.title.trim() || c.content.trim());

  let pdfDoc: PDFDocument;
  let filledExistingAcroForm = false;

  // Tenter de charger le PDF original privé s'il existe
  if (input.originalFileKey) {
    const originalBytes = await readPrivateFile(input.originalFileKey);
    if (originalBytes) {
      try {
        const loaded = await PDFDocument.load(originalBytes, { ignoreEncryption: true });
        try {
          const form = loaded.getForm();
          const formFields = form.getFields();
          if (formFields.length > 0) {
            for (const ff of formFields) {
              const name = ff.getName();
              const matchedValue =
                input.fieldValues[name] ??
                input.fieldValues[name.toLowerCase()] ??
                undefined;
              if (matchedValue !== undefined) {
                try {
                  const tf = form.getTextField(name);
                  tf.setText(sanitizePdfText(matchedValue));
                  filledExistingAcroForm = true;
                } catch {
                  // Ignore non-text form fields
                }
              }
            }
            if (filledExistingAcroForm) {
              form.flatten();
            }
          }
        } catch {
          // Pas de formulaire AcroForm exploitable
        }
        pdfDoc = loaded;
      } catch {
        pdfDoc = await PDFDocument.create();
      }
    } else {
      pdfDoc = await PDFDocument.create();
    }
  } else {
    pdfDoc = await PDFDocument.create();
  }

  // Si un PDF original avec AcroForm a été rempli et qu'il n'y a pas de clauses/tableaux supplémentaires, retourner directement
  const hasTableOrClauses =
    clauses.length > 0 || fields.some((f) => f.type === "table");
  if (filledExistingAcroForm && !hasTableOrClauses) {
    return pdfDoc.save();
  }

  // Sinon, si le PDF original existait sans AcroForm (ou avec clauses en annexe),
  // on ajoute une page structurée propre ou on génère le document complet si pdfDoc est vide.
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontSerifBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);

  const PAGE_W = 595;
  const PAGE_H = 842;
  const MARGIN_X = 50;
  const CONTENT_W = PAGE_W - MARGIN_X * 2;
  const BOTTOM_Y = 72;

  const brownDark = rgb(0.22, 0.16, 0.13);
  const brownMuted = rgb(0.45, 0.37, 0.31);
  const gold = rgb(0.77, 0.6, 0.24);
  const ink = rgb(0.12, 0.12, 0.12);
  const borderLight = rgb(0.86, 0.83, 0.78);
  const bgSoft = rgb(0.97, 0.96, 0.94);

  const pages: PDFPage[] = [];
  let page = pdfDoc.addPage([PAGE_W, PAGE_H]);
  pages.push(page);
  let y = PAGE_H - 52;

  const newPage = () => {
    page = pdfDoc.addPage([PAGE_W, PAGE_H]);
    pages.push(page);
    y = PAGE_H - 55;
    // Subtle continuation bar
    page.drawRectangle({
      x: 0,
      y: PAGE_H - 8,
      width: PAGE_W,
      height: 8,
      color: brownDark,
    });
  };

  const ensureSpace = (needed: number) => {
    if (y - needed < BOTTOM_Y) {
      newPage();
    }
  };

  // Top accent bar
  page.drawRectangle({
    x: 0,
    y: PAGE_H - 12,
    width: PAGE_W,
    height: 12,
    color: brownDark,
  });
  page.drawRectangle({
    x: 0,
    y: PAGE_H - 16,
    width: PAGE_W,
    height: 4,
    color: gold,
  });

  // En-tête document
  const headerTitle = sanitizePdfText(layout.headerTitle || input.templateName);
  const titleLines = wrapText(headerTitle.toUpperCase(), fontSerifBold, 19, CONTENT_W);
  for (const tl of titleLines) {
    page.drawText(tl, {
      x: MARGIN_X,
      y,
      size: 19,
      font: fontSerifBold,
      color: brownDark,
    });
    y -= 24;
  }

  if (layout.headerSubtitle) {
    const subLines = wrapText(layout.headerSubtitle, font, 10, CONTENT_W);
    for (const sl of subLines) {
      page.drawText(sl, {
        x: MARGIN_X,
        y,
        size: 10,
        font,
        color: brownMuted,
      });
      y -= 14;
    }
  }

  const dateFormatted = sanitizePdfText(
    generatedAt.toLocaleDateString("fr-FR", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    })
  );
  const refPrefix = sanitizePdfText(layout.referencePrefix || "DOC");
  const refCode = `${refPrefix}-${generatedAt.getFullYear()}-${String(
    generatedAt.getTime()
  ).slice(-5)}`;

  page.drawText(sanitizePdfText(`Référence : ${refCode}   |   Date : ${dateFormatted}`), {
    x: MARGIN_X,
    y: y - 4,
    size: 9,
    font,
    color: brownMuted,
  });
  y -= 16;

  page.drawLine({
    start: { x: MARGIN_X, y },
    end: { x: PAGE_W - MARGIN_X, y },
    thickness: 1,
    color: gold,
  });
  y -= 22;

  // Corps structuré si bodyTemplate est fourni
  if (layout.bodyTemplate && layout.bodyTemplate.trim()) {
    const interpolated = interpolateTemplate(layout.bodyTemplate, input.fieldValues, fields);
    const bodyLines = wrapText(interpolated, font, 11, CONTENT_W);
    for (const line of bodyLines) {
      ensureSpace(16);
      if (line === "") {
        y -= 10;
      } else {
        page.drawText(line, {
          x: MARGIN_X,
          y,
          size: 11,
          font,
          color: ink,
        });
        y -= 16;
      }
    }
    y -= 14;
  } else {
    // Rendu structuré des champs standards
    const regularFields = fields.filter((f) => f.type !== "table" && f.type !== "signature");
    for (const field of regularFields) {
      const rawValue = input.fieldValues[field.key] || "—";
      const displayValue =
        field.type === "number" && rawValue !== "—" && !Number.isNaN(Number(rawValue))
          ? Number(rawValue).toLocaleString("fr-FR")
          : rawValue;

      const valueLines = wrapText(displayValue, font, 10.5, CONTENT_W - 20);
      const blockHeight = 20 + valueLines.length * 14 + 12;
      ensureSpace(blockHeight);

      page.drawText(sanitizePdfText(`${field.label} :`), {
        x: MARGIN_X,
        y,
        size: 10,
        font: fontBold,
        color: brownMuted,
      });
      y -= 15;

      for (const vl of valueLines) {
        ensureSpace(15);
        page.drawText(vl, {
          x: MARGIN_X + 10,
          y,
          size: 10.5,
          font,
          color: ink,
        });
        y -= 14;
      }

      page.drawLine({
        start: { x: MARGIN_X, y: y + 4 },
        end: { x: PAGE_W - MARGIN_X, y: y + 4 },
        thickness: 0.4,
        color: borderLight,
      });
      y -= 12;
    }
  }

  // Rendu des champs tableaux
  const tableFields = fields.filter((f) => f.type === "table");
  for (const tf of tableFields) {
    const rows = parseTableRows(input.fieldValues[tf.key]);
    const cols =
      tf.columns && tf.columns.length > 0
        ? tf.columns
        : [
            { key: "designation", label: "Désignation", type: "text" as const },
            { key: "quantite", label: "Qté", type: "number" as const },
            { key: "prix_unitaire", label: "Prix unitaire", type: "number" as const },
            { key: "total", label: "Total", type: "number" as const },
          ];

    ensureSpace(70);
    page.drawText(sanitizePdfText(tf.label), {
      x: MARGIN_X,
      y,
      size: 12,
      font: fontBold,
      color: brownDark,
    });
    y -= 18;

    const colWidth = CONTENT_W / cols.length;
    const rowH = 22;

    // Header row
    page.drawRectangle({
      x: MARGIN_X,
      y: y - rowH + 6,
      width: CONTENT_W,
      height: rowH,
      color: brownDark,
    });
    cols.forEach((c, idx) => {
      page.drawText(sanitizePdfText(c.label).slice(0, 26), {
        x: MARGIN_X + idx * colWidth + 6,
        y: y - 10,
        size: 9,
        font: fontBold,
        color: rgb(1, 1, 1),
      });
    });
    y -= rowH;

    if (rows.length === 0) {
      page.drawRectangle({
        x: MARGIN_X,
        y: y - rowH + 6,
        width: CONTENT_W,
        height: rowH,
        borderColor: borderLight,
        borderWidth: 0.5,
      });
      page.drawText("Aucune ligne renseignée", {
        x: MARGIN_X + 6,
        y: y - 10,
        size: 9,
        font,
        color: brownMuted,
      });
      y -= rowH;
    } else {
      rows.forEach((row, rIdx) => {
        ensureSpace(rowH + 10);
        if (rIdx % 2 === 1) {
          page.drawRectangle({
            x: MARGIN_X,
            y: y - rowH + 6,
            width: CONTENT_W,
            height: rowH,
            color: bgSoft,
          });
        }
        page.drawRectangle({
          x: MARGIN_X,
          y: y - rowH + 6,
          width: CONTENT_W,
          height: rowH,
          borderColor: borderLight,
          borderWidth: 0.5,
        });
        cols.forEach((c, cIdx) => {
          const cellText = sanitizePdfText(String(row[c.key] ?? "")).slice(0, 28);
          page.drawText(cellText, {
            x: MARGIN_X + cIdx * colWidth + 6,
            y: y - 10,
            size: 9,
            font,
            color: ink,
          });
        });
        y -= rowH;
      });
    }
    y -= 18;
  }

  // Clauses complémentaires ajoutées par l'utilisateur
  if (clauses.length > 0) {
    ensureSpace(50);
    page.drawText("Clauses complémentaires", {
      x: MARGIN_X,
      y,
      size: 12,
      font: fontBold,
      color: brownDark,
    });
    y -= 18;

    clauses.forEach((clause, idx) => {
      ensureSpace(40);
      const heading = sanitizePdfText(
        `${idx + 1}. ${clause.title.trim() || "Clause particulière"}`
      );
      page.drawText(heading, {
        x: MARGIN_X,
        y,
        size: 10.5,
        font: fontBold,
        color: brownMuted,
      });
      y -= 15;
      const lines = wrapText(clause.content, font, 10, CONTENT_W - 10);
      for (const l of lines) {
        ensureSpace(15);
        page.drawText(l, {
          x: MARGIN_X + 10,
          y,
          size: 10,
          font,
          color: ink,
        });
        y -= 14;
      }
      y -= 10;
    });
  }

  // Bloc Signatures
  const signatureFields = fields.filter((f) => f.type === "signature");
  if (layout.showSignature || signatureFields.length > 0) {
    ensureSpace(110);
    y -= 10;
    const leftLabel = sanitizePdfText(
      layout.signatureLeftLabel || signatureFields[0]?.label || "Première partie"
    );
    const rightLabel = sanitizePdfText(
      layout.signatureRightLabel || signatureFields[1]?.label || "Seconde partie"
    );
    const boxW = (CONTENT_W - 24) / 2;
    const boxH = 74;

    // Left signature box
    page.drawRectangle({
      x: MARGIN_X,
      y: y - boxH,
      width: boxW,
      height: boxH,
      borderColor: borderLight,
      borderWidth: 0.8,
      color: bgSoft,
    });
    page.drawText(leftLabel, {
      x: MARGIN_X + 10,
      y: y - 16,
      size: 9.5,
      font: fontBold,
      color: brownDark,
    });
    const leftSigVal = signatureFields[0]
      ? sanitizePdfText(input.fieldValues[signatureFields[0].key] || "")
      : "";
    if (leftSigVal) {
      page.drawText(leftSigVal, {
        x: MARGIN_X + 10,
        y: y - 38,
        size: 10,
        font,
        color: ink,
      });
    } else {
      page.drawText("Signature et cachet :", {
        x: MARGIN_X + 10,
        y: y - 34,
        size: 8.5,
        font,
        color: brownMuted,
      });
    }

    // Right signature box
    const rightX = MARGIN_X + boxW + 24;
    page.drawRectangle({
      x: rightX,
      y: y - boxH,
      width: boxW,
      height: boxH,
      borderColor: borderLight,
      borderWidth: 0.8,
      color: bgSoft,
    });
    page.drawText(rightLabel, {
      x: rightX + 10,
      y: y - 16,
      size: 9.5,
      font: fontBold,
      color: brownDark,
    });
    const rightSigVal = signatureFields[1]
      ? sanitizePdfText(input.fieldValues[signatureFields[1].key] || "")
      : "";
    if (rightSigVal) {
      page.drawText(rightSigVal, {
        x: rightX + 10,
        y: y - 38,
        size: 10,
        font,
        color: ink,
      });
    } else {
      page.drawText("Signature et mention « Lu et approuvé » :", {
        x: rightX + 10,
        y: y - 34,
        size: 8.5,
        font,
        color: brownMuted,
      });
    }

    y -= boxH + 16;
  }

  // Pieds de page sur toutes les pages générées
  const totalPages = pages.length;
  const footerText = sanitizePdfText(
    layout.footerText || `LES ARCHIVES — ${input.documentTitle} — Généré le ${dateFormatted}`
  );
  pages.forEach((p, idx) => {
    p.drawLine({
      start: { x: MARGIN_X, y: 48 },
      end: { x: PAGE_W - MARGIN_X, y: 48 },
      thickness: 0.6,
      color: borderLight,
    });
    p.drawText(footerText.slice(0, 88), {
      x: MARGIN_X,
      y: 34,
      size: 8,
      font,
      color: brownMuted,
    });
    const pageLabel = `Page ${idx + 1} / ${totalPages}`;
    const labelW = font.widthOfTextAtSize(pageLabel, 8);
    p.drawText(pageLabel, {
      x: PAGE_W - MARGIN_X - labelW,
      y: 34,
      size: 8,
      font: fontBold,
      color: brownMuted,
    });
  });

  return pdfDoc.save();
}
