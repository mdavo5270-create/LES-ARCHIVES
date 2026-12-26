import fs from "fs/promises";
import path from "path";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type PDFImage } from "pdf-lib";

export type ActeDonationData = {
  tribunal: string;
  reference: string;
  avocatNom: string;
  defuntCivilite: string;
  defuntNom: string;
  defuntNaissance: string;
  defuntLieuNaissance: string;
  defuntAdresse: string;
  defuntNationalite: string;
  montantEuros: string;
  montantLettres: string;
  banque: string;
  beneficiaireCivilite: string;
  beneficiaireNom: string;
  beneficiaireNaissance: string;
  beneficiaireLieuNaissance: string;
  beneficiaireResidence: string;
  dateActe: string;
  articlesLoi: string;
  juridictionUk: string;
  /** FR | UK | FR_UK */
  pays: "FR" | "UK" | "FR_UK";
};

export const ACTE_DONATION_SAMPLE: ActeDonationData = {
  tribunal: "Tribunal de Première Instance de Paris",
  reference: "N°87425 - 254 MJLDH / TPIC / OMMQ",
  avocatNom: "Maître Gilbert Aboukrat",
  defuntCivilite: "Mme",
  defuntNom: "Colon Denise",
  defuntNaissance: "27 juillet 1942",
  defuntLieuNaissance: "Paris",
  defuntAdresse: "171 Avenue de Verdun, France",
  defuntNationalite: "Française",
  montantEuros: "512 000",
  montantLettres: "Cinq cent douze mille",
  banque: "BNP Paribas",
  beneficiaireCivilite: "Mr",
  beneficiaireNom: "Lulzim Hasmeta",
  beneficiaireNaissance: "28/04/1976",
  beneficiaireLieuNaissance: "Albanie",
  beneficiaireResidence: "Albanie",
  dateActe: "11/09/2020",
  articlesLoi:
    "article 4 de la loi 77-995 du 18-12-77 et articles 943, 931, 936, 952, 958 et 1076 du Code civil, ainsi que la loi n°2006-228 du 05 juin 2006",
  juridictionUk: "High Court of Justice of England and Wales",
  pays: "FR_UK",
};

function clean(s: string): string {
  return (s || "").replace(/\s+/g, " ").replace(/[\u201c\u201d\u00ab\u00bb]/g, '"').trim();
}

export function mapFieldsToActeDonation(values: Record<string, string>): ActeDonationData {
  const g = (k: string, fallback = "") => clean(values[k] || fallback);
  return {
    tribunal: g("tribunal", ACTE_DONATION_SAMPLE.tribunal),
    reference: g("reference", ACTE_DONATION_SAMPLE.reference),
    avocatNom: g("avocat_nom", ACTE_DONATION_SAMPLE.avocatNom),
    defuntCivilite: g("defunt_civilite", ACTE_DONATION_SAMPLE.defuntCivilite),
    defuntNom: g("defunt_nom", ACTE_DONATION_SAMPLE.defuntNom),
    defuntNaissance: g("defunt_naissance", ACTE_DONATION_SAMPLE.defuntNaissance),
    defuntLieuNaissance: g("defunt_lieu_naissance", ACTE_DONATION_SAMPLE.defuntLieuNaissance),
    defuntAdresse: g("defunt_adresse", ACTE_DONATION_SAMPLE.defuntAdresse),
    defuntNationalite: g("defunt_nationalite", ACTE_DONATION_SAMPLE.defuntNationalite),
    montantEuros: g("montant_euros", ACTE_DONATION_SAMPLE.montantEuros),
    montantLettres: g("montant_lettres", ACTE_DONATION_SAMPLE.montantLettres),
    banque: g("banque", ACTE_DONATION_SAMPLE.banque),
    beneficiaireCivilite: g("beneficiaire_civilite", ACTE_DONATION_SAMPLE.beneficiaireCivilite),
    beneficiaireNom: g("beneficiaire_nom", ACTE_DONATION_SAMPLE.beneficiaireNom),
    beneficiaireNaissance: g("beneficiaire_naissance", ACTE_DONATION_SAMPLE.beneficiaireNaissance),
    beneficiaireLieuNaissance: g("beneficiaire_lieu_naissance", ACTE_DONATION_SAMPLE.beneficiaireLieuNaissance),
    beneficiaireResidence: g("beneficiaire_residence", ACTE_DONATION_SAMPLE.beneficiaireResidence),
    dateActe: g("date_acte", ACTE_DONATION_SAMPLE.dateActe),
    articlesLoi: g("articles_loi", ACTE_DONATION_SAMPLE.articlesLoi),
    juridictionUk: g("juridiction_uk", ACTE_DONATION_SAMPLE.juridictionUk),
    pays: (() => {
      const p = g("pays", "FR_UK").toUpperCase();
      if (p === "FR" || p.startsWith("FRANCE")) return "FR" as const;
      if (p === "UK" || p.startsWith("ROYAUME") || p.startsWith("UNITED")) return "UK" as const;
      return "FR_UK" as const;
    })(),
  };
}

function wrap(text: string, font: PDFFont, size: number, maxW: number): string[] {
  const words = clean(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const candidate = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(candidate, size) <= maxW) line = candidate;
    else {
      if (line) lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

async function loadPublicAsset(relPath: string): Promise<Buffer | null> {
  for (const file of [path.join(process.cwd(), "public", relPath), path.join(process.cwd(), relPath)]) {
    try {
      return await fs.readFile(file);
    } catch {
      /* next */
    }
  }
  const bases = [
    process.env.NEXTAUTH_URL,
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "",
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "",
    "https://les-archives.vercel.app",
  ].filter(Boolean) as string[];
  for (const base of bases) {
    try {
      const url = `${base.replace(/\/$/, "")}/${relPath.replace(/^\//, "")}`;
      const res = await fetch(url, { cache: "force-cache" });
      if (!res.ok) continue;
      const ab = await res.arrayBuffer();
      if (ab.byteLength > 0) return Buffer.from(ab);
    } catch {
      /* next */
    }
  }
  console.error("[acte-donation] asset manquant:", relPath);
  return null;
}

function drawFrenchFlag(page: PDFPage, x: number, y: number, w: number, h: number) {
  const third = w / 3;
  page.drawRectangle({ x, y, width: third, height: h, color: rgb(0.0, 0.14, 0.58) });
  page.drawRectangle({ x: x + third, y, width: third, height: h, color: rgb(1, 1, 1) });
  page.drawRectangle({ x: x + 2 * third, y, width: third, height: h, color: rgb(0.89, 0.15, 0.21) });
  page.drawRectangle({ x, y, width: w, height: h, borderColor: rgb(0.55, 0.45, 0.15), borderWidth: 0.6 });
}

function drawUkFlag(page: PDFPage, x: number, y: number, w: number, h: number) {
  page.drawRectangle({ x, y, width: w, height: h, color: rgb(0.0, 0.14, 0.45) });
  page.drawRectangle({ x: x + w * 0.42, y, width: w * 0.16, height: h, color: rgb(1, 1, 1) });
  page.drawRectangle({ x, y: y + h * 0.38, width: w, height: h * 0.24, color: rgb(1, 1, 1) });
  page.drawRectangle({ x: x + w * 0.45, y, width: w * 0.1, height: h, color: rgb(0.8, 0.1, 0.15) });
  page.drawRectangle({ x, y: y + h * 0.42, width: w, height: h * 0.16, color: rgb(0.8, 0.1, 0.15) });
  page.drawRectangle({ x, y, width: w, height: h, borderColor: rgb(0.55, 0.45, 0.15), borderWidth: 0.6 });
}

function ornateBorder(page: PDFPage, pageW: number, pageH: number, m: number) {
  const gold = rgb(0.72, 0.55, 0.12);
  const goldLight = rgb(0.85, 0.72, 0.35);
  page.drawRectangle({ x: m, y: m, width: pageW - 2 * m, height: pageH - 2 * m, borderColor: gold, borderWidth: 2 });
  page.drawRectangle({ x: m + 5, y: m + 5, width: pageW - 2 * m - 10, height: pageH - 2 * m - 10, borderColor: goldLight, borderWidth: 0.8 });
  page.drawRectangle({ x: m + 9, y: m + 9, width: pageW - 2 * m - 18, height: pageH - 2 * m - 18, borderColor: gold, borderWidth: 0.5 });
  for (const [cx, cy] of [
    [m + 12, pageH - m - 18],
    [pageW - m - 22, pageH - m - 18],
    [m + 12, m + 12],
    [pageW - m - 22, m + 12],
  ] as const) {
    page.drawText("*", { x: cx, y: cy, size: 11, color: gold });
  }
}

export async function acteDonationPdfBytes(data: ActeDonationData): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]);
  const pageW = page.getWidth();
  const pageH = page.getHeight();
  const font = await pdfDoc.embedFont(StandardFonts.TimesRoman);
  const fontBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
  const fontItalic = await pdfDoc.embedFont(StandardFonts.TimesRomanItalic);

  const margin = 26;
  const contentL = margin + 16;
  const contentR = pageW - margin - 16;
  const maxW = contentR - contentL;

  page.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: rgb(0.99, 0.98, 0.95) });
  ornateBorder(page, pageW, pageH, margin);

  let sealImg: PDFImage | null = null;
  const sealPng = await loadPublicAsset("templates/justice-seal.png");
  if (sealPng) {
    sealImg = await pdfDoc.embedPng(sealPng).catch(() => null);
  }
  if (!sealImg) {
    const sealJpg = await loadPublicAsset("templates/justice-seal.jpg");
    if (sealJpg) sealImg = await pdfDoc.embedJpg(sealJpg).catch(() => null);
  }

  const sealH = 92;
  const sealW = sealImg ? Math.min((sealImg.width / sealImg.height) * sealH, 70) : 56;
  const sealY = pageH - margin - 22 - sealH;
  if (sealImg) {
    page.drawImage(sealImg, { x: contentL + 4, y: sealY, width: sealW, height: sealH });
    page.drawImage(sealImg, { x: contentR - sealW - 4, y: sealY, width: sealW, height: sealH });
  }

  const flagW = 52;
  const flagH = 30;
  const flagY = sealY - 10 - flagH;
  const paysForFlags = data.pays || "FR_UK";
  if (paysForFlags === "FR" || paysForFlags === "FR_UK") {
    drawFrenchFlag(page, contentL + 8, flagY, flagW, flagH);
  }
  if (paysForFlags === "UK" || paysForFlags === "FR_UK") {
    drawUkFlag(page, contentR - flagW - 8, flagY, flagW, flagH);
  }
  if (paysForFlags === "FR") {
    drawFrenchFlag(page, contentR - flagW - 8, flagY, flagW, flagH);
  }
  if (paysForFlags === "UK") {
    drawUkFlag(page, contentL + 8, flagY, flagW, flagH);
  }

  let y = pageH - margin - 48;
  const center = (text: string, size: number, f: PDFFont, color = rgb(0.08, 0.08, 0.08)) => {
    const w = f.widthOfTextAtSize(text, size);
    page.drawText(text, { x: (pageW - w) / 2, y, size, font: f, color });
  };

  const pays = data.pays || "FR_UK";
  if (pays === "FR") {
    center("REPUBLIQUE FRANCAISE", 13, fontBold, rgb(0.65, 0.05, 0.1));
    y -= 14;
    center("Ministere de la Justice et de la Legislation", 9, font, rgb(0.12, 0.2, 0.4));
  } else if (pays === "UK") {
    center("UNITED KINGDOM", 13, fontBold, rgb(0.05, 0.1, 0.4));
    y -= 14;
    center("Ministry of Justice", 9, font, rgb(0.12, 0.2, 0.4));
  } else {
    center("REPUBLIQUE FRANCAISE", 12, fontBold, rgb(0.65, 0.05, 0.1));
    y -= 13;
    center("FRENCH REPUBLIC", 8, fontItalic, rgb(0.35, 0.35, 0.4));
    y -= 12;
    center("Ministere de la Justice  ·  Ministry of Justice", 8.5, font, rgb(0.12, 0.2, 0.4));
    y -= 11;
    center("& United Kingdom — Cross-border deed", 8, fontItalic, rgb(0.25, 0.25, 0.35));
  }
  y -= 14;
  page.drawLine({ start: { x: contentL + 70, y }, end: { x: contentR - 70, y }, thickness: 0.7, color: rgb(0.72, 0.55, 0.12) });
  y -= 16;
  if (pays === "UK") {
    center(data.juridictionUk, 10.5, fontBold);
  } else if (pays === "FR") {
    center(data.tribunal, 10.5, fontBold);
  } else {
    center(data.tribunal, 10.5, fontBold);
    y -= 11;
    center(data.juridictionUk, 8.5, fontItalic, rgb(0.25, 0.25, 0.3));
  }
  y -= 12;
  center(data.reference, 8.5, font, rgb(0.2, 0.2, 0.2));
  y -= 16;
  if (pays === "UK") {
    center("DEED OF DONATION", 15, fontBold, rgb(0.08, 0.22, 0.5));
  } else if (pays === "FR") {
    center("ACTE DE DONATION", 15, fontBold, rgb(0.08, 0.22, 0.5));
  } else {
    center("ACTE DE DONATION", 15, fontBold, rgb(0.08, 0.22, 0.5));
    y -= 13;
    center("DEED OF DONATION", 10, fontItalic, rgb(0.15, 0.28, 0.55));
  }
  y -= 18;

  page.drawRectangle({ x: contentL, y: y - 4, width: maxW, height: 18, color: rgb(0.93, 0.9, 0.82) });
  const band =
    pays === "FR"
      ? "Document officiel — Republique francaise"
      : pays === "UK"
        ? "Official instrument — United Kingdom"
        : "France · United Kingdom  |  Document bilingue / Bilingual instrument";
  const bw = font.widthOfTextAtSize(band, 8);
  page.drawText(band, { x: (pageW - bw) / 2, y, size: 8, font, color: rgb(0.25, 0.2, 0.1) });
  y -= 22;

  const paragraphsFr = [
    `Je soussigne ${data.avocatNom}, avocat de la defunte ${data.defuntCivilite} ${data.defuntNom}, nee le ${data.defuntNaissance} a ${data.defuntLieuNaissance}, domiciliee ${data.defuntAdresse}, de nationalite ${data.defuntNationalite}, declare avoir donne definitivement et sans condition prealable la somme de ${data.montantLettres} euros (${data.montantEuros} EUR), deposee aupres de ${data.banque}, a`,
    `${data.beneficiaireCivilite} ${data.beneficiaireNom}, ne(e) le ${data.beneficiaireNaissance} en ${data.beneficiaireLieuNaissance}, residant actuellement en ${data.beneficiaireResidence}. Le beneficiaire est le seul ayant droit sur ces fonds issus de l'heritage. La donatrice n'ayant pas d'enfant(s), le present don est irrevocable, a la difference d'un testament.`,
    `Conformement a ${data.articlesLoi}, et au nom de la Justice francaise, la presente formalite est constatee.`,
    `A compter du ${data.dateActe}, apres certification par le ${data.tribunal} et reconnaissance aupres de ${data.juridictionUk}, ${data.beneficiaireCivilite} ${data.beneficiaireNom} est habilite(e) a faire usage du present acte pour le retrait des fonds, sous reserve des taxes et formalites en vigueur.`,
    `Toute question relative a ces fonds pourra etre adressee par l'intermediaire de ${data.avocatNom}.`,
    `J'atteste que les informations figurant sur le present acte de donation sont exactes, authentiques et conformes.`,
  ];
  const paragraphsEn = [
    `I, the undersigned ${data.avocatNom}, counsel for the late ${data.defuntCivilite} ${data.defuntNom}, born on ${data.defuntNaissance} in ${data.defuntLieuNaissance}, residing at ${data.defuntAdresse}, of ${data.defuntNationalite} nationality, hereby declare that the sum of ${data.montantLettres} euros (${data.montantEuros} EUR), held with ${data.banque}, has been irrevocably donated, without prior condition, to`,
    `${data.beneficiaireCivilite} ${data.beneficiaireNom}, born on ${data.beneficiaireNaissance} in ${data.beneficiaireLieuNaissance}, currently residing in ${data.beneficiaireResidence}. The beneficiary is the sole person entitled to these funds from the estate. This donation is irrevocable.`,
    `As from ${data.dateActe}, following certification by ${data.tribunal} and recognition before ${data.juridictionUk}, the beneficiary may rely on this deed for the withdrawal of said funds, subject to applicable taxes and formalities.`,
    `I certify that the information set out in this deed of donation is true, authentic and lawful.`,
  ];

  const bodySize = 9;
  const leading = 11.5;

  const drawBlock = (title: string, paras: string[]) => {
    if (y < margin + 80) return;
    page.drawText(title, { x: contentL, y, size: 9, font: fontBold, color: rgb(0.08, 0.22, 0.5) });
    y -= 13;
    for (const para of paras) {
      for (const line of wrap(para, font, bodySize, maxW)) {
        if (y < margin + 70) return;
        page.drawText(line, { x: contentL, y, size: bodySize, font, color: rgb(0.1, 0.1, 0.1) });
        y -= leading;
      }
      y -= 5;
    }
    y -= 4;
  };

  if (pays === "FR") {
    drawBlock("Acte", paragraphsFr);
  } else if (pays === "UK") {
    drawBlock("Deed", paragraphsEn);
  } else {
    drawBlock("Version francaise", paragraphsFr);
    if (y > margin + 90) {
      page.drawLine({ start: { x: contentL + 20, y }, end: { x: contentR - 20, y }, thickness: 0.4, color: rgb(0.75, 0.7, 0.55) });
      y -= 12;
    }
    drawBlock("English version", paragraphsEn);
  }

  if (y > margin + 75) {
    y -= 6;
    page.drawText("Fait pour valoir ce que de droit.  /  Given for all legal intents and purposes.", {
      x: contentL, y, size: 8, font: fontItalic, color: rgb(0.25, 0.25, 0.25),
    });
    y -= 28;
    page.drawText(`L'avocat / Counsel: ${data.avocatNom}`, { x: contentL, y, size: 9, font: fontBold });
    y -= 34;
    page.drawLine({ start: { x: contentL, y }, end: { x: contentL + 170, y }, thickness: 0.7, color: rgb(0.15, 0.15, 0.15) });
    page.drawText("Signature et cachet / Signature & seal", { x: contentL, y: y - 11, size: 7.5, font: fontItalic, color: rgb(0.4, 0.4, 0.4) });
    page.drawLine({ start: { x: contentR - 170, y }, end: { x: contentR, y }, thickness: 0.7, color: rgb(0.15, 0.15, 0.15) });
    const right = "Tribunal / Court";
    const rw = fontItalic.widthOfTextAtSize(right, 7.5);
    page.drawText(right, { x: contentR - rw, y: y - 11, size: 7.5, font: fontItalic, color: rgb(0.4, 0.4, 0.4) });
  }

  return pdfDoc.save();
}

export function acteDonationPreviewLines(data: ActeDonationData): string[] {
  const pays = data.pays || "FR_UK";
  const header =
    pays === "FR"
      ? ["REPUBLIQUE FRANCAISE", "Acte de donation — France"]
      : pays === "UK"
        ? ["UNITED KINGDOM", "Deed of Donation — United Kingdom"]
        : ["REPUBLIQUE FRANCAISE / FRENCH REPUBLIC", "France · United Kingdom — Deed of Donation"];
  const title =
    pays === "UK" ? "DEED OF DONATION" : pays === "FR" ? "ACTE DE DONATION" : "ACTE DE DONATION / DEED OF DONATION";
  const court =
    pays === "UK" ? [data.juridictionUk] : pays === "FR" ? [data.tribunal] : [data.tribunal, data.juridictionUk];
  return [
    ...header,
    ...court,
    data.reference,
    title,
    "",
    `Avocat / Counsel: ${data.avocatNom}`,
    `Donateur: ${data.defuntCivilite} ${data.defuntNom}`,
    `Ne(e) le ${data.defuntNaissance} a ${data.defuntLieuNaissance}`,
    `Adresse: ${data.defuntAdresse}`,
    `Nationalite: ${data.defuntNationalite}`,
    `Montant: ${data.montantLettres} EUR (${data.montantEuros})`,
    `Banque: ${data.banque}`,
    `Beneficiaire: ${data.beneficiaireCivilite} ${data.beneficiaireNom}`,
    `Ne(e) le ${data.beneficiaireNaissance} — ${data.beneficiaireLieuNaissance}`,
    `Residence: ${data.beneficiaireResidence}`,
    `Date: ${data.dateActe}`,
  ];
}

export const ACTE_DONATION_FIELDS = [
  {
    key: "pays",
    label: "Pays de l'acte",
    type: "select",
    required: true,
    options: ["FR", "UK", "FR_UK"],
  },
  { key: "tribunal", label: "Tribunal (France)", type: "text", required: false },
  { key: "juridiction_uk", label: "Juridiction Royaume-Uni", type: "text", required: false },
  { key: "reference", label: "Reference / N° d'acte", type: "text", required: true },
  { key: "avocat_nom", label: "Nom de l'avocat / Counsel", type: "text", required: true },
  { key: "defunt_civilite", label: "Civilite donateur", type: "text", required: true },
  { key: "defunt_nom", label: "Nom complet donateur", type: "text", required: true },
  { key: "defunt_naissance", label: "Date de naissance donateur", type: "text", required: true },
  { key: "defunt_lieu_naissance", label: "Lieu de naissance donateur", type: "text", required: true },
  { key: "defunt_adresse", label: "Adresse du donateur", type: "text", required: true },
  { key: "defunt_nationalite", label: "Nationalite du donateur", type: "text", required: true },
  { key: "montant_euros", label: "Montant (chiffres)", type: "text", required: true },
  { key: "montant_lettres", label: "Montant (en lettres)", type: "text", required: true },
  { key: "banque", label: "Banque / etablissement", type: "text", required: true },
  { key: "beneficiaire_civilite", label: "Civilite beneficiaire", type: "text", required: true },
  { key: "beneficiaire_nom", label: "Nom complet beneficiaire", type: "text", required: true },
  { key: "beneficiaire_naissance", label: "Date de naissance beneficiaire", type: "text", required: true },
  { key: "beneficiaire_lieu_naissance", label: "Lieu de naissance beneficiaire", type: "text", required: true },
  { key: "beneficiaire_residence", label: "Residence actuelle beneficiaire", type: "text", required: true },
  { key: "date_acte", label: "Date de l'acte", type: "text", required: true },
  { key: "articles_loi", label: "References legales (articles)", type: "textarea", required: false },
] as const;
