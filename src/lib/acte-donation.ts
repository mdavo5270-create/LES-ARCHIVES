import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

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
};

function clean(s: string): string {
  return (s || "")
    .replace(/\s+/g, " ")
    .replace(/[“”«»]/g, '"')
    .trim();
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
    beneficiaireLieuNaissance: g(
      "beneficiaire_lieu_naissance",
      ACTE_DONATION_SAMPLE.beneficiaireLieuNaissance
    ),
    beneficiaireResidence: g("beneficiaire_residence", ACTE_DONATION_SAMPLE.beneficiaireResidence),
    dateActe: g("date_acte", ACTE_DONATION_SAMPLE.dateActe),
    articlesLoi: g("articles_loi", ACTE_DONATION_SAMPLE.articlesLoi),
  };
}

function wrap(text: string, font: PDFFont, size: number, maxW: number): string[] {
  const words = clean(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const candidate = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(candidate, size) <= maxW) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

function drawFrenchFlag(page: PDFPage, x: number, y: number, w: number, h: number) {
  const third = w / 3;
  page.drawRectangle({ x, y, width: third, height: h, color: rgb(0.0, 0.14, 0.58) });
  page.drawRectangle({ x: x + third, y, width: third, height: h, color: rgb(1, 1, 1) });
  page.drawRectangle({
    x: x + 2 * third,
    y,
    width: third,
    height: h,
    color: rgb(0.89, 0.15, 0.21),
  });
  page.drawRectangle({
    x,
    y,
    width: w,
    height: h,
    borderColor: rgb(0.75, 0.65, 0.2),
    borderWidth: 0.8,
  });
}

function drawScaleSeal(page: PDFPage, cx: number, cy: number, r: number, font: PDFFont) {
  page.drawCircle({
    x: cx,
    y: cy,
    size: r,
    borderColor: rgb(0.12, 0.25, 0.55),
    borderWidth: 1.2,
  });
  page.drawCircle({
    x: cx,
    y: cy,
    size: r - 3,
    borderColor: rgb(0.12, 0.25, 0.55),
    borderWidth: 0.6,
  });
  // simplified scales
  page.drawLine({
    start: { x: cx, y: cy + r * 0.45 },
    end: { x: cx, y: cy - r * 0.35 },
    thickness: 1.1,
    color: rgb(0.12, 0.25, 0.55),
  });
  page.drawLine({
    start: { x: cx - r * 0.45, y: cy + r * 0.15 },
    end: { x: cx + r * 0.45, y: cy + r * 0.15 },
    thickness: 1.1,
    color: rgb(0.12, 0.25, 0.55),
  });
  page.drawCircle({
    x: cx - r * 0.45,
    y: cy + r * 0.05,
    size: 4,
    borderColor: rgb(0.12, 0.25, 0.55),
    borderWidth: 0.8,
  });
  page.drawCircle({
    x: cx + r * 0.45,
    y: cy + r * 0.05,
    size: 4,
    borderColor: rgb(0.12, 0.25, 0.55),
    borderWidth: 0.8,
  });
  const label = "JUSTICE";
  const lw = font.widthOfTextAtSize(label, 5);
  page.drawText(label, {
    x: cx - lw / 2,
    y: cy - r * 0.55,
    size: 5,
    font,
    color: rgb(0.12, 0.25, 0.55),
  });
}

function starBorder(page: PDFPage, pageW: number, pageH: number, margin: number) {
  const gold = rgb(0.72, 0.58, 0.15);
  // outer frame
  page.drawRectangle({
    x: margin,
    y: margin,
    width: pageW - 2 * margin,
    height: pageH - 2 * margin,
    borderColor: gold,
    borderWidth: 1.2,
  });
  page.drawRectangle({
    x: margin + 4,
    y: margin + 4,
    width: pageW - 2 * margin - 8,
    height: pageH - 2 * margin - 8,
    borderColor: gold,
    borderWidth: 0.6,
  });
  // star dots along border
  const step = 14;
  for (let x = margin + 8; x < pageW - margin - 4; x += step) {
    page.drawText("*", { x, y: pageH - margin - 10, size: 7, color: gold });
    page.drawText("*", { x, y: margin + 4, size: 7, color: gold });
  }
  for (let y = margin + 12; y < pageH - margin - 8; y += step) {
    page.drawText("*", { x: margin + 4, y, size: 7, color: gold });
    page.drawText("*", { x: pageW - margin - 10, y, size: 7, color: gold });
  }
}

/**
 * Acte de donation A4 — en-tête officiel stylisé, corps justifié, sceaux.
 */
export async function acteDonationPdfBytes(data: ActeDonationData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]); // A4
  const pageW = page.getWidth();
  const pageH = page.getHeight();
  const font = await doc.embedFont(StandardFonts.TimesRoman);
  const fontBold = await doc.embedFont(StandardFonts.TimesRomanBold);
  const fontItalic = await doc.embedFont(StandardFonts.TimesRomanItalic);

  const margin = 28;
  const contentL = margin + 18;
  const contentR = pageW - margin - 18;
  const maxW = contentR - contentL;

  starBorder(page, pageW, pageH, margin);

  // Flags
  const flagW = 70;
  const flagH = 42;
  drawFrenchFlag(page, contentL + 10, pageH - 95, flagW, flagH);
  drawFrenchFlag(page, contentR - flagW - 10, pageH - 95, flagW, flagH);

  let y = pageH - 118;
  const centerText = (text: string, size: number, f: PDFFont, color = rgb(0, 0, 0)) => {
    const w = f.widthOfTextAtSize(text, size);
    page.drawText(text, { x: (pageW - w) / 2, y, size, font: f, color });
  };

  centerText("REPUBLIQUE DE FRANCE", 14, fontBold, rgb(0.75, 0.05, 0.1));
  y -= 16;
  centerText("MINISTERE DE LA JUSTICE ET DE LA LEGISLATION", 9, font, rgb(0.1, 0.2, 0.45));
  y -= 14;
  page.drawLine({
    start: { x: contentL + 40, y },
    end: { x: contentR - 40, y },
    thickness: 0.5,
    color: rgb(0.4, 0.4, 0.4),
  });
  y -= 22;

  // Seals + tribunal
  drawScaleSeal(page, contentL + 28, y - 8, 22, font);
  drawScaleSeal(page, contentR - 28, y - 8, 22, font);

  centerText(data.tribunal, 11, fontBold, rgb(0.05, 0.05, 0.05));
  y -= 14;
  page.drawLine({
    start: { x: contentL + 80, y },
    end: { x: contentR - 80, y },
    thickness: 0.4,
    color: rgb(0.5, 0.5, 0.5),
  });
  y -= 14;
  centerText(data.reference, 9, font);
  y -= 18;
  centerText("ACTE DE DONATION", 16, fontBold, rgb(0.08, 0.25, 0.55));
  y -= 22;

  const paragraphs: string[] = [
    `Je soussigné ${data.avocatNom}, avocat de la défunte ${data.defuntCivilite} ${data.defuntNom} née le ${data.defuntNaissance} à ${data.defuntLieuNaissance} et ayant son domicile à l'adresse : ${data.defuntAdresse} de nationalité ${data.defuntNationalite}, déclare avoir donné définitivement sans aucune condition préalable la somme d'une valeur de ${data.montantLettres} Euros (${data.montantEuros} €) se trouvant au sein de la Banque ${data.banque} à`,
    `${data.beneficiaireCivilite} ${data.beneficiaireNom} né(e) le ${data.beneficiaireNaissance} en ${data.beneficiaireLieuNaissance} ; vivant actuellement en ${data.beneficiaireResidence}. Le bénéficiaire, ainsi propriétaire des fonds, est l'unique à avoir accès à l'héritage de la défunte. La donatrice n'a pas d'enfant(s), ce qui signifie qu'on ne peut les déshériter au profit d'un tiers. Elle se dépouille donc définitivement de cet argent et ne peut en aucun cas reprendre ce qu'elle a donné. À la différence du testament qui peut être révoqué à tout moment, le don est irrévocable.`,
    `J'ai dit et déclaré, la main gauche sur le cœur devant le procureur de la République de France et au nom de la Justice Française par les présentes, ma requérante leur signifie conformément à ${data.articlesLoi}.`,
    `À partir de ce jour le ${data.dateActe} et après certification et législation du ${data.tribunal}, que ${data.beneficiaireCivilite} ${data.beneficiaireNom} a le plein pouvoir d'user cet acte de donation pour retirer les dits fonds et pourra en tout lieu et en toute circonstance présenter cet acte de donation pour le retrait de ces fonds en s'acquittant de toute taxe en vigueur et après approbation du Ministre de l'économie Française.`,
    `Ma requérante dit qu'elle s'engagera à répondre par la voix de l'avocat ${data.avocatNom} à toutes éventualités, les questions afférentes à ces fonds.`,
    `J'atteste que les informations fournies à partir de ce dit acte de donation sont valables, authentiques et légales.`,
  ];

  const bodySize = 9.5;
  const leading = 12.5;

  for (const para of paragraphs) {
    const lines = wrap(para, font, bodySize, maxW);
    for (const line of lines) {
      if (y < margin + 50) break;
      page.drawText(line, {
        x: contentL,
        y,
        size: bodySize,
        font,
        color: rgb(0.08, 0.08, 0.08),
      });
      y -= leading;
    }
    y -= 6;
  }

  // Signature block
  y -= 8;
  if (y > margin + 70) {
    page.drawText("Fait pour valoir ce que de droit.", {
      x: contentL,
      y,
      size: 9,
      font: fontItalic,
    });
    y -= 28;
    page.drawText(`L'avocat : ${data.avocatNom}`, {
      x: contentL,
      y,
      size: 9,
      font: fontBold,
    });
    y -= 36;
    page.drawLine({
      start: { x: contentL, y },
      end: { x: contentL + 160, y },
      thickness: 0.6,
      color: rgb(0.2, 0.2, 0.2),
    });
    page.drawText("Signature et cachet", {
      x: contentL,
      y: y - 12,
      size: 8,
      font: fontItalic,
      color: rgb(0.35, 0.35, 0.35),
    });

    page.drawLine({
      start: { x: contentR - 160, y },
      end: { x: contentR, y },
      thickness: 0.6,
      color: rgb(0.2, 0.2, 0.2),
    });
    const rightLabel = "Le Tribunal";
    const rw = fontItalic.widthOfTextAtSize(rightLabel, 8);
    page.drawText(rightLabel, {
      x: contentR - rw,
      y: y - 12,
      size: 8,
      font: fontItalic,
      color: rgb(0.35, 0.35, 0.35),
    });
  }

  return doc.save();
}

/** Lignes de prévisualisation éditeur (texte brut). */
export function acteDonationPreviewLines(data: ActeDonationData): string[] {
  return [
    "REPUBLIQUE DE FRANCE",
    "MINISTERE DE LA JUSTICE ET DE LA LEGISLATION",
    data.tribunal,
    data.reference,
    "ACTE DE DONATION",
    "",
    `Avocat : ${data.avocatNom}`,
    `Défunt(e) : ${data.defuntCivilite} ${data.defuntNom}`,
    `Né(e) le ${data.defuntNaissance} à ${data.defuntLieuNaissance}`,
    `Adresse : ${data.defuntAdresse}`,
    `Nationalité : ${data.defuntNationalite}`,
    `Montant : ${data.montantLettres} Euros (${data.montantEuros} €)`,
    `Banque : ${data.banque}`,
    `Bénéficiaire : ${data.beneficiaireCivilite} ${data.beneficiaireNom}`,
    `Né(e) le ${data.beneficiaireNaissance} en ${data.beneficiaireLieuNaissance}`,
    `Résidence : ${data.beneficiaireResidence}`,
    `Date de l'acte : ${data.dateActe}`,
  ];
}

export const ACTE_DONATION_FIELDS = [
  { key: "tribunal", label: "Tribunal", type: "text", required: true },
  { key: "reference", label: "Référence / N° d'acte", type: "text", required: true },
  { key: "avocat_nom", label: "Nom de l'avocat", type: "text", required: true },
  { key: "defunt_civilite", label: "Civilité défunte/donateur", type: "text", required: true },
  { key: "defunt_nom", label: "Nom complet défunte/donateur", type: "text", required: true },
  { key: "defunt_naissance", label: "Date de naissance donateur", type: "text", required: true },
  {
    key: "defunt_lieu_naissance",
    label: "Lieu de naissance donateur",
    type: "text",
    required: true,
  },
  { key: "defunt_adresse", label: "Adresse du donateur", type: "text", required: true },
  { key: "defunt_nationalite", label: "Nationalité du donateur", type: "text", required: true },
  { key: "montant_euros", label: "Montant (chiffres)", type: "text", required: true },
  { key: "montant_lettres", label: "Montant (en lettres)", type: "text", required: true },
  { key: "banque", label: "Banque / établissement", type: "text", required: true },
  {
    key: "beneficiaire_civilite",
    label: "Civilité bénéficiaire",
    type: "text",
    required: true,
  },
  { key: "beneficiaire_nom", label: "Nom complet bénéficiaire", type: "text", required: true },
  {
    key: "beneficiaire_naissance",
    label: "Date de naissance bénéficiaire",
    type: "text",
    required: true,
  },
  {
    key: "beneficiaire_lieu_naissance",
    label: "Lieu de naissance bénéficiaire",
    type: "text",
    required: true,
  },
  {
    key: "beneficiaire_residence",
    label: "Résidence actuelle bénéficiaire",
    type: "text",
    required: true,
  },
  { key: "date_acte", label: "Date de l'acte", type: "text", required: true },
  {
    key: "articles_loi",
    label: "Références légales (articles)",
    type: "textarea",
    required: false,
  },
] as const;
