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

/** Embleme justice bleu (cercle + balance) fidele au modele */
function drawJusticeScales(page: PDFPage, cx: number, cy: number, r: number) {
  const blue = rgb(0.1, 0.28, 0.55);
  const blueDark = rgb(0.06, 0.18, 0.42);
  // Anneau exterieur
  page.drawCircle({ x: cx, y: cy, size: r, borderColor: blue, borderWidth: 2.4 });
  page.drawCircle({ x: cx, y: cy, size: r - 2.5, borderColor: blue, borderWidth: 0.7 });
  // Potence centrale
  const top = cy + r * 0.42;
  const beamY = cy + r * 0.22;
  page.drawLine({ start: { x: cx, y: top }, end: { x: cx, y: cy - r * 0.12 }, thickness: 2.0, color: blueDark });
  // Barre horizontale
  page.drawLine({
    start: { x: cx - r * 0.52, y: beamY },
    end: { x: cx + r * 0.52, y: beamY },
    thickness: 1.8,
    color: blueDark,
  });
  // Chaines / supports
  page.drawLine({ start: { x: cx - r * 0.52, y: beamY }, end: { x: cx - r * 0.52, y: cy - r * 0.08 }, thickness: 1.3, color: blue });
  page.drawLine({ start: { x: cx + r * 0.52, y: beamY }, end: { x: cx + r * 0.52, y: cy - r * 0.08 }, thickness: 1.3, color: blue });
  // Plateaux (petits arcs simules par lignes)
  page.drawLine({
    start: { x: cx - r * 0.68, y: cy - r * 0.08 },
    end: { x: cx - r * 0.36, y: cy - r * 0.08 },
    thickness: 1.6,
    color: blueDark,
  });
  page.drawLine({
    start: { x: cx + r * 0.36, y: cy - r * 0.08 },
    end: { x: cx + r * 0.68, y: cy - r * 0.08 },
    thickness: 1.6,
    color: blueDark,
  });
  // Base du pied
  page.drawLine({
    start: { x: cx - r * 0.28, y: cy - r * 0.38 },
    end: { x: cx + r * 0.28, y: cy - r * 0.38 },
    thickness: 1.7,
    color: blueDark,
  });
  page.drawLine({
    start: { x: cx, y: cy - r * 0.12 },
    end: { x: cx, y: cy - r * 0.38 },
    thickness: 1.5,
    color: blue,
  });
}


function starBorder(page: PDFPage, pageW: number, pageH: number, m: number, font: PDFFont) {
  const gold = rgb(0.75, 0.58, 0.1);
  page.drawRectangle({
    x: m, y: m, width: pageW - 2 * m, height: pageH - 2 * m,
    borderColor: gold, borderWidth: 1.4,
  });
  const step = 9;
  for (let x = m + 5; x < pageW - m - 3; x += step) {
    page.drawText("*", { x, y: pageH - m - 9, size: 7.5, font, color: gold });
    page.drawText("*", { x, y: m + 3, size: 7.5, font, color: gold });
  }
  for (let y = m + 11; y < pageH - m - 6; y += step) {
    page.drawText("*", { x: m + 3, y, size: 7.5, font, color: gold });
    page.drawText("*", { x: pageW - m - 10, y, size: 7.5, font, color: gold });
  }
}

function drawFrenchFlag(page: PDFPage, x: number, y: number, w: number, h: number) {
  const third = w / 3;
  page.drawRectangle({ x, y, width: third, height: h, color: rgb(0.0, 0.14, 0.58) });
  page.drawRectangle({ x: x + third, y, width: third, height: h, color: rgb(1, 1, 1) });
  page.drawRectangle({ x: x + 2 * third, y, width: third + 0.4, height: h, color: rgb(0.93, 0.16, 0.22) });
  page.drawRectangle({ x, y, width: w, height: h, borderColor: rgb(0.55, 0.45, 0.15), borderWidth: 0.6 });
}

function drawUkFlag(page: PDFPage, x: number, y: number, w: number, h: number) {
  page.drawRectangle({ x, y, width: w, height: h, color: rgb(0.0, 0.13, 0.4) });
  page.drawRectangle({ x: x + w * 0.42, y, width: w * 0.16, height: h, color: rgb(1, 1, 1) });
  page.drawRectangle({ x, y: y + h * 0.38, width: w, height: h * 0.24, color: rgb(1, 1, 1) });
  page.drawRectangle({ x: x + w * 0.45, y, width: w * 0.1, height: h, color: rgb(0.8, 0.1, 0.15) });
  page.drawRectangle({ x, y: y + h * 0.42, width: w, height: h * 0.16, color: rgb(0.8, 0.1, 0.15) });
  page.drawRectangle({ x, y, width: w, height: h, borderColor: rgb(0.55, 0.45, 0.12), borderWidth: 0.5 });
}

function wrap(text: string, font: PDFFont, size: number, maxW: number): string[] {
  const cleaned = (text || "").replace(/\s+/g, " ").trim();
  const words = cleaned.split(" ").filter(Boolean);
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

function safe(s: string): string {
  return (s || "")
    .replace(/\u2019/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u2013|\u2014/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u0153/g, "oe")
    .replace(/\u0152/g, "OE")
    .replace(/\u20ac/g, "EUR")
    .normalize("NFC");
}

export async function acteDonationPdfBytes(data: ActeDonationData): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]);
  const pageW = page.getWidth();
  const pageH = page.getHeight();
  const font = await pdfDoc.embedFont(StandardFonts.TimesRoman);
  const fontBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
  const fontItalic = await pdfDoc.embedFont(StandardFonts.TimesRomanItalic);

  const margin = 24;
  const contentL = margin + 22;
  const contentR = pageW - margin - 22;
  const maxW = contentR - contentL;
  const pays = data.pays || "FR";

  page.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: rgb(1, 1, 1) });
  starBorder(page, pageW, pageH, margin, font);

  // --- Assets ---
  let flagL: PDFImage | null = null;
  let flagR: PDFImage | null = null;
  let sealL: PDFImage | null = null;
  let sealR: PDFImage | null = null;
  const fl = await loadPublicAsset("templates/fr-flag.png");
  const fr = await loadPublicAsset("templates/fr-flag-2.png");
  const sl = await loadPublicAsset("templates/justice-scales-blue.png");
  const sr = await loadPublicAsset("templates/justice-scales-blue-r.png");
  if (fl) flagL = await pdfDoc.embedPng(fl).catch(() => null);
  if (fr) flagR = await pdfDoc.embedPng(fr).catch(() => null);
  if (sl) sealL = await pdfDoc.embedPng(sl).catch(() => null);
  if (sr) sealR = await pdfDoc.embedPng(sr).catch(() => null);

  // ========== ZONE 1 : DRAPEAUX (haut, sans chevauchement) ==========
  const flagW = 78;
  const flagH = 48;
  const flagY = pageH - margin - 16 - flagH;
  if (pays === "UK") {
    drawUkFlag(page, contentL, flagY, flagW, flagH);
    drawUkFlag(page, contentR - flagW, flagY, flagW, flagH);
  } else {
    // Drapeaux vectoriels nets (pas de recadrage sale)
    drawFrenchFlag(page, contentL, flagY, flagW, flagH);
    drawFrenchFlag(page, contentR - flagW, flagY, flagW, flagH);
  }

  // ========== ZONE 2 : TITRES (sous les drapeaux) ==========
  let y = flagY - 22;

  const center = (text: string, size: number, f: PDFFont, color = rgb(0, 0, 0)) => {
    const t = safe(text);
    const w = f.widthOfTextAtSize(t, size);
    page.drawText(t, { x: Math.max(contentL, (pageW - w) / 2), y, size, font: f, color });
  };

  if (pays === "UK") {
    center("UNITED KINGDOM", 15, fontBold, rgb(0.05, 0.12, 0.4));
    y -= 16;
    center("MINISTRY OF JUSTICE", 9.5, font, rgb(0.12, 0.22, 0.45));
  } else {
    center("REPUBLIQUE DE FRANCE", 15, fontBold, rgb(0.72, 0.05, 0.1));
    y -= 16;
    center("MINISTERE DE LA JUSTICE ET DE LA LEGISLATION", 9.5, font, rgb(0.12, 0.22, 0.48));
  }
  y -= 14;

  // Pointilles
  page.drawLine({
    start: { x: contentL + 55, y },
    end: { x: contentR - 55, y },
    thickness: 0.55,
    color: rgb(0.2, 0.2, 0.25),
    dashArray: [1.8, 1.8],
  });
  y -= 10;

  // ========== ZONE 3 : SCEAUX + TRIBUNAL ==========
  const sealRadius = 34;
  const sealCy = y - sealRadius - 4;
  drawJusticeScales(page, contentL + sealRadius + 2, sealCy, sealRadius);
  drawJusticeScales(page, contentR - sealRadius - 2, sealCy, sealRadius);

  // Texte tribunal centre verticalement avec les sceaux
  const midY = sealCy;
  y = midY + 8;
  if (pays === "UK") {
    center(safe(data.juridictionUk), 10, fontBold);
  } else {
    const trib = safe(data.tribunal);
    center(trib.endsWith(".") ? trib : trib + ".", 10.5, fontBold);
  }
  y = midY - 6;
  page.drawLine({
    start: { x: contentL + sealRadius * 2 + 8, y },
    end: { x: contentR - sealRadius * 2 - 8, y },
    thickness: 0.5,
    color: rgb(0.3, 0.3, 0.35),
    dashArray: [1.5, 1.5],
  });
  y = sealCy - sealRadius - 14;
  center(safe(data.reference), 9.5, font);
  y -= 18;

  // ========== ZONE 4 : TITRE ACTE ==========
  if (pays === "UK") {
    center("DEED OF DONATION", 16, fontBold, rgb(0.1, 0.28, 0.58));
  } else {
    center("ACTE DE DONATION", 16, fontBold, rgb(0.1, 0.28, 0.58));
  }
  y -= 20;

  // ========== ZONE 5 : CORPS ==========
  const bodySize = 10;
  const leading = 13.2;
  const red = rgb(0.7, 0.05, 0.08);

  const avocat = safe(data.avocatNom);
  const donCiv = safe(data.defuntCivilite);
  const donNom = safe(data.defuntNom);
  const donNais = safe(data.defuntNaissance);
  const donLieu = safe(data.defuntLieuNaissance);
  const donAdr = safe(data.defuntAdresse);
  const donNat = safe(data.defuntNationalite);
  const montL = safe(data.montantLettres);
  const montE = safe(data.montantEuros);
  const banque = safe(data.banque);
  const benCiv = safe(data.beneficiaireCivilite);
  const benNom = safe(data.beneficiaireNom);
  const benNais = safe(data.beneficiaireNaissance);
  const benLieu = safe(data.beneficiaireLieuNaissance);
  const benRes = safe(data.beneficiaireResidence);
  const dateActe = safe(data.dateActe);
  const articles = safe(data.articlesLoi);
  const tribunal = safe(data.tribunal);

  type Seg = { t: string; bold?: boolean; red?: boolean };

  const drawRich = (segments: Seg[]) => {
    let x = contentL;
    const drawWord = (word: string, bold?: boolean, isRed?: boolean) => {
      const f = bold ? fontBold : font;
      const color = isRed ? red : rgb(0.05, 0.05, 0.05);
      const ww = f.widthOfTextAtSize(word + " ", bodySize);
      if (x + ww > contentR + 2 && x > contentL) {
        y -= leading;
        x = contentL;
      }
      if (y < margin + 36) return false;
      page.drawText(word, { x, y, size: bodySize, font: f, color });
      x += ww;
      return true;
    };
    for (const seg of segments) {
      for (const w of seg.t.split(/\s+/).filter(Boolean)) {
        if (!drawWord(w, seg.bold, seg.red)) return;
      }
    }
    y -= leading + 3;
  };

  if (pays === "UK") {
    const parasEn = [
      `I, the undersigned ${avocat}, counsel for the late ${donCiv} ${donNom}, born on ${donNais} in ${donLieu}, residing at ${donAdr}, of ${donNat} nationality, hereby declare that the sum of ${montL} euros (${montE} EUR), held with ${banque}, has been irrevocably donated without prior condition to ${benCiv} ${benNom}, born on ${benNais} in ${benLieu}, currently residing in ${benRes}.`,
      `The beneficiary is the sole person entitled to these funds from the estate. This donation is irrevocable.`,
      `As from ${dateActe}, following certification by ${safe(data.juridictionUk)}, the beneficiary may rely on this deed for the withdrawal of said funds, subject to applicable taxes and formalities.`,
      `I certify that the information set out in this deed of donation is true, authentic and lawful.`,
    ];
    for (const p of parasEn) {
      for (const line of wrap(p, font, bodySize, maxW)) {
        if (y < margin + 40) break;
        page.drawText(line, { x: contentL, y, size: bodySize, font, color: rgb(0.05, 0.05, 0.05) });
        y -= leading;
      }
      y -= 5;
    }
  } else {
    drawRich([
      { t: "Je soussign\u00e9" },
      { t: avocat, bold: true, red: true },
      { t: "avocat de la d\u00e9funte" },
      { t: `${donCiv} ${donNom}`, bold: true, red: true },
      { t: `n\u00e9e le ${donNais} \u00e0 ${donLieu} et ayant son domicile \u00e0 l'adresse : ${donAdr} de nationalit\u00e9 ${donNat}, d\u00e9clare avoir donn\u00e9e d\u00e9finitivement sans aucune condition pr\u00e9alable la somme d'une valeur de` },
      { t: `${montL} Euros (${montE} EUR)`, bold: true },
      { t: "se trouvant au sein de la Banque" },
      { t: banque, bold: true, red: true },
      { t: "\u00e0" },
    ]);
    drawRich([
      { t: `${benCiv} ${benNom}`, bold: true, red: true },
      { t: `n\u00e9(e) le ${benNais} en ${benLieu} ; vivant actuellement en ${benRes}. Le b\u00e9n\u00e9ficiaire, ainsi propri\u00e9taire des fonds, est l'unique \u00e0 avoir acc\u00e8s \u00e0 l'h\u00e9ritage de la d\u00e9funte. La donatrice n'a pas d'enfant(s), ce qui signifie qu'on ne peut les d\u00e9sh\u00e9riter au profit d'un tiers. Elle se d\u00e9pouille donc d\u00e9finitivement de cet argent et ne peut en aucun cas reprendre ce qu'elle a donn\u00e9. \u00c0 la diff\u00e9rence du testament qui peut \u00eatre r\u00e9voqu\u00e9 \u00e0 tout moment. Le don est irr\u00e9vocable.` },
    ]);
    drawRich([
      { t: "J'ai dit et d\u00e9clar\u00e9, la main gauche sur le coeur devant le procureur de la r\u00e9publique de France et au nom de la Justice Fran\u00e7aise par les pr\u00e9sentes, ma requ\u00e9rante leur signifie conform\u00e9ment \u00e0" },
      {
        t:
          articles ||
          "l'article 4 de la loi 77-995 du 18-12-77 et articles 943, 931, 936, 952, 958 et 1076 du Code civil, ainsi que la loi n\u00b02006-228 du 05 juin 2006",
        red: true,
      },
      { t: "." },
    ]);
    drawRich([
      { t: `\u00c0 partir de ce jour le ${dateActe} et apr\u00e8s certification et l\u00e9gislation du ${tribunal}, que` },
      { t: `${benCiv} ${benNom}`, bold: true, red: true },
      { t: "a le plein pouvoir d'user cet acte de donation pour retirer les dits fonds et pourra en tout lieu et en toute circonstance pr\u00e9senter cet acte de donation pour le retrait de ces fonds en s'acquittant de toute taxe en vigueur et apr\u00e8s approbation du Ministre de l'\u00e9conomie Fran\u00e7aise." },
    ]);
    drawRich([
      { t: "Ma requ\u00e9rante dit qu'elle s'engagera \u00e0 r\u00e9pondre par la voix de l'avocat" },
      { t: avocat, bold: true, red: true },
      { t: "\u00e0 toutes \u00e9ventualit\u00e9s, les questions aff\u00e9rentes \u00e0 ces fonds." },
    ]);
    drawRich([
      { t: "J'atteste que les informations fournies \u00e0 partir de ce dit acte de donation sont valables, authentiques et l\u00e9gales." },
    ]);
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
