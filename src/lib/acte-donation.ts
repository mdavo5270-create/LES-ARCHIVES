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

function starBorder(page: PDFPage, pageW: number, pageH: number, m: number, font: PDFFont) {
  const gold = rgb(0.72, 0.58, 0.12);
  // Cadre double
  page.drawRectangle({
    x: m, y: m, width: pageW - 2 * m, height: pageH - 2 * m,
    borderColor: gold, borderWidth: 1.8,
  });
  page.drawRectangle({
    x: m + 5, y: m + 5, width: pageW - 2 * m - 10, height: pageH - 2 * m - 10,
    borderColor: gold, borderWidth: 0.6,
  });
  // Étoiles continues (comme l'original)
  const step = 11;
  for (let x = m + 8; x < pageW - m - 6; x += step) {
    page.drawText("*", { x, y: pageH - m - 11, size: 9, font, color: gold });
    page.drawText("*", { x, y: m + 5, size: 9, font, color: gold });
  }
  for (let y = m + 14; y < pageH - m - 10; y += step) {
    page.drawText("*", { x: m + 5, y, size: 9, font, color: gold });
    page.drawText("*", { x: pageW - m - 12, y, size: 9, font, color: gold });
  }
}

function drawFrenchFlag(page: PDFPage, x: number, y: number, w: number, h: number) {
  const third = w / 3;
  page.drawRectangle({ x, y, width: third, height: h, color: rgb(0.0, 0.14, 0.58) });
  page.drawRectangle({ x: x + third, y, width: third, height: h, color: rgb(1, 1, 1) });
  page.drawRectangle({ x: x + 2 * third, y, width: third, height: h, color: rgb(0.93, 0.16, 0.22) });
  page.drawRectangle({
    x, y, width: w, height: h,
    borderColor: rgb(0.55, 0.45, 0.12), borderWidth: 0.7,
  });
}

function drawUkFlag(page: PDFPage, x: number, y: number, w: number, h: number) {
  page.drawRectangle({ x, y, width: w, height: h, color: rgb(0.0, 0.13, 0.4) });
  page.drawRectangle({ x: x + w * 0.42, y, width: w * 0.16, height: h, color: rgb(1, 1, 1) });
  page.drawRectangle({ x, y: y + h * 0.38, width: w, height: h * 0.24, color: rgb(1, 1, 1) });
  page.drawRectangle({ x: x + w * 0.45, y, width: w * 0.1, height: h, color: rgb(0.8, 0.1, 0.15) });
  page.drawRectangle({ x, y: y + h * 0.42, width: w, height: h * 0.16, color: rgb(0.8, 0.1, 0.15) });
  page.drawRectangle({
    x, y, width: w, height: h,
    borderColor: rgb(0.55, 0.45, 0.12), borderWidth: 0.7,
  });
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

/**
 * PDF A4 fidèle au modèle fourni : bordure étoilée, drapeaux, emblèmes justice, titres RF, corps justifié.
 */
export async function acteDonationPdfBytes(data: ActeDonationData): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]);
  const pageW = page.getWidth();
  const pageH = page.getHeight();
  const font = await pdfDoc.embedFont(StandardFonts.TimesRoman);
  const fontBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
  const fontItalic = await pdfDoc.embedFont(StandardFonts.TimesRomanItalic);

  const m = 22;
  const contentL = m + 20;
  const contentR = pageW - m - 20;
  const maxW = contentR - contentL;
  const pays = data.pays || "FR_UK";

  // Fond blanc (comme l'original)
  page.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: rgb(1, 1, 1) });
  starBorder(page, pageW, pageH, m, font);

  // Emblèmes justice
  let sealImg: PDFImage | null = null;
  const sealPng = await loadPublicAsset("templates/justice-seal.png");
  if (sealPng) sealImg = await pdfDoc.embedPng(sealPng).catch(() => null);
  if (!sealImg) {
    const sealJpg = await loadPublicAsset("templates/justice-seal.jpg");
    if (sealJpg) sealImg = await pdfDoc.embedJpg(sealJpg).catch(() => null);
  }

  // Drapeaux en haut
  const flagW = 58;
  const flagH = 36;
  const flagY = pageH - m - 22 - flagH;
  if (pays === "FR" || pays === "FR_UK") {
    drawFrenchFlag(page, contentL, flagY, flagW, flagH);
  }
  if (pays === "UK") {
    drawUkFlag(page, contentL, flagY, flagW, flagH);
  }
  if (pays === "UK" || pays === "FR_UK") {
    drawUkFlag(page, contentR - flagW, flagY, flagW, flagH);
  }
  if (pays === "FR") {
    drawFrenchFlag(page, contentR - flagW, flagY, flagW, flagH);
  }

  let y = pageH - m - 28;

  const center = (text: string, size: number, f: PDFFont, color = rgb(0, 0, 0)) => {
    const clean = text.replace(/[^\x20-\x7E\u00C0-\u024F]/g, "");
    const w = f.widthOfTextAtSize(clean, size);
    page.drawText(clean, { x: (pageW - w) / 2, y, size, font: f, color });
  };

  // Titres centrés entre les drapeaux
  if (pays === "UK") {
    center("UNITED KINGDOM", 13, fontBold, rgb(0.05, 0.12, 0.4));
    y -= 14;
    center("MINISTRY OF JUSTICE", 9, font, rgb(0.12, 0.22, 0.45));
  } else {
    center("REPUBLIQUE DE FRANCE", 14, fontBold, rgb(0.75, 0.05, 0.1));
    y -= 14;
    if (pays === "FR_UK") {
      center("FRENCH REPUBLIC", 8, fontItalic, rgb(0.35, 0.35, 0.4));
      y -= 11;
    }
    center("MINISTERE DE LA JUSTICE ET DE LA LEGISLATION", 8.5, font, rgb(0.1, 0.2, 0.45));
    if (pays === "FR_UK") {
      y -= 10;
      center("Ministry of Justice — United Kingdom (cross-border)", 7.5, fontItalic, rgb(0.3, 0.3, 0.35));
    }
  }
  y -= 12;

  // Ligne pointillée
  page.drawLine({
    start: { x: contentL + 50, y },
    end: { x: contentR - 50, y },
    thickness: 0.5,
    color: rgb(0.35, 0.35, 0.35),
    dashArray: [2, 2],
  });
  y -= 8;

  // Emblèmes de chaque côté du tribunal
  const sealH = 68;
  const sealW = sealImg ? Math.min((sealImg.width / sealImg.height) * sealH, 58) : 50;
  const sealY = y - sealH + 8;
  if (sealImg) {
    page.drawImage(sealImg, { x: contentL - 4, y: sealY, width: sealW, height: sealH });
    page.drawImage(sealImg, { x: contentR - sealW + 4, y: sealY, width: sealW, height: sealH });
  }

  y -= 10;
  if (pays === "UK") {
    center(data.juridictionUk, 10, fontBold);
  } else {
    center(data.tribunal, 10.5, fontBold);
  }
  y -= 12;
  page.drawLine({
    start: { x: contentL + 70, y },
    end: { x: contentR - 70, y },
    thickness: 0.45,
    color: rgb(0.4, 0.4, 0.4),
    dashArray: [2, 2],
  });
  y -= 12;
  if (pays === "FR_UK") {
    center(data.juridictionUk, 8, fontItalic, rgb(0.25, 0.25, 0.3));
    y -= 11;
  }
  center(data.reference, 9, font);
  y -= 16;

  if (pays === "UK") {
    center("DEED OF DONATION", 16, fontBold, rgb(0.08, 0.25, 0.55));
  } else {
    center("ACTE DE DONATION", 16, fontBold, rgb(0.08, 0.25, 0.55));
    if (pays === "FR_UK") {
      y -= 13;
      center("DEED OF DONATION", 10, fontItalic, rgb(0.12, 0.28, 0.55));
    }
  }
  y -= 18;

  // Corps — texte proche de l'original
  const bodySize = 9.2;
  const leading = 11.8;

  const parasFr = [
    `Je soussigne ${data.avocatNom} avocat de la defunte ${data.defuntCivilite} ${data.defuntNom} nee le ${data.defuntNaissance} a ${data.defuntLieuNaissance} et ayant son domicile a l'adresse : ${data.defuntAdresse} de nationalite ${data.defuntNationalite}, declare avoir donne definitivement sans aucune condition prealable la somme d'une valeur de ${data.montantLettres} Euros (${data.montantEuros} EUR) se trouvant au sein de la Banque ${data.banque} a`,
    `${data.beneficiaireCivilite} ${data.beneficiaireNom} ne(e) le ${data.beneficiaireNaissance} en ${data.beneficiaireLieuNaissance} ; vivant actuellement en ${data.beneficiaireResidence}. Le beneficiaire, ainsi proprietaire des fonds, est l'unique a avoir acces a l'heritage de la defunte. La donatrice n'a pas d'enfant(s), ce qui signifie qu'on ne peut les desheriter au profit d'un tiers. Elle se depouille donc definitivement de cet argent et ne peut en aucun cas reprendre ce qu'elle a donne. A la difference du testament qui peut etre revoque a tout moment. Le don est irrevocable.`,
    `J'ai dit et declare, la main gauche sur le coeur devant le procureur de la republique de France et au nom de la Justice Francaise par les presentes, ma requerante leur signifie conformement a ${data.articlesLoi}.`,
    `A partir de ce jour le ${data.dateActe} et apres certification et legislation du ${data.tribunal}, que ${data.beneficiaireCivilite} ${data.beneficiaireNom} a le plein pouvoir d'user cet acte de donation pour retirer les dits fonds et pourra en tout lieu et en toute circonstance presenter cet acte de donation pour le retrait de ces fonds en s'acquittant de toute taxe en vigueur et apres approbation du Ministre de l'economie Francaise.`,
    `Ma requerante dit qu'elle s'engagera a repondre par la voix de l'avocat ${data.avocatNom} a toutes eventualites, les questions afferentes a ces fonds.`,
    `J'atteste que les informations fournies a partir de ce dit acte de donation sont valables, authentiques et legales.`,
  ];

  const parasEn = [
    `I, the undersigned ${data.avocatNom}, counsel for the late ${data.defuntCivilite} ${data.defuntNom}, born on ${data.defuntNaissance} in ${data.defuntLieuNaissance}, residing at ${data.defuntAdresse}, of ${data.defuntNationalite} nationality, hereby declare that the sum of ${data.montantLettres} euros (${data.montantEuros} EUR), held with ${data.banque}, has been irrevocably donated without prior condition to`,
    `${data.beneficiaireCivilite} ${data.beneficiaireNom}, born on ${data.beneficiaireNaissance} in ${data.beneficiaireLieuNaissance}, currently residing in ${data.beneficiaireResidence}. The beneficiary is the sole person entitled to these funds from the estate. This donation is irrevocable.`,
    `As from ${data.dateActe}, following certification by ${pays === "UK" ? data.juridictionUk : data.tribunal}${pays === "FR_UK" ? ` and recognition before ${data.juridictionUk}` : ""}, the beneficiary may rely on this deed for the withdrawal of said funds, subject to applicable taxes and formalities.`,
    `I certify that the information set out in this deed of donation is true, authentic and lawful.`,
  ];

  const drawParas = (paras: string[]) => {
    for (const para of paras) {
      for (const line of wrap(para, font, bodySize, maxW)) {
        if (y < m + 70) return;
        page.drawText(line, {
          x: contentL,
          y,
          size: bodySize,
          font,
          color: rgb(0.05, 0.05, 0.05),
        });
        y -= leading;
      }
      y -= 5;
    }
  };

  if (pays === "UK") {
    drawParas(parasEn);
  } else if (pays === "FR") {
    drawParas(parasFr);
  } else {
    drawParas(parasFr);
    if (y > m + 100) {
      page.drawLine({
        start: { x: contentL + 30, y },
        end: { x: contentR - 30, y },
        thickness: 0.4,
        color: rgb(0.7, 0.65, 0.4),
      });
      y -= 12;
      center("English version", 9, fontBold, rgb(0.08, 0.22, 0.5));
      y -= 12;
      drawParas(parasEn);
    }
  }

  // Signatures
  if (y > m + 75) {
    y -= 8;
    page.drawText(
      pays === "UK"
        ? "Given for all legal intents and purposes."
        : "Fait pour valoir ce que de droit.",
      { x: contentL, y, size: 8.5, font: fontItalic, color: rgb(0.2, 0.2, 0.2) }
    );
    y -= 26;
    page.drawText(
      pays === "UK" ? `Counsel: ${data.avocatNom}` : `L'avocat : ${data.avocatNom}`,
      { x: contentL, y, size: 9, font: fontBold }
    );
    y -= 32;
    page.drawLine({
      start: { x: contentL, y },
      end: { x: contentL + 150, y },
      thickness: 0.7,
      color: rgb(0.1, 0.1, 0.1),
    });
    page.drawText(pays === "UK" ? "Signature & seal" : "Signature et cachet", {
      x: contentL,
      y: y - 11,
      size: 7.5,
      font: fontItalic,
      color: rgb(0.4, 0.4, 0.4),
    });
    page.drawLine({
      start: { x: contentR - 150, y },
      end: { x: contentR, y },
      thickness: 0.7,
      color: rgb(0.1, 0.1, 0.1),
    });
    const right = pays === "UK" ? "Court" : "Le Tribunal";
    const rw = fontItalic.widthOfTextAtSize(right, 7.5);
    page.drawText(right, {
      x: contentR - rw,
      y: y - 11,
      size: 7.5,
      font: fontItalic,
      color: rgb(0.4, 0.4, 0.4),
    });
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
