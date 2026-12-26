import type { PDFFont } from "pdf-lib";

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
