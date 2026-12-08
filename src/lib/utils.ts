export function cn(...classes: (string | undefined | null | false)[]) {
  return classes.filter(Boolean).join(" ");
}

export function formatCredits(n: number): string {
  return new Intl.NumberFormat("fr-FR").format(n) + " cr\u00e9dits";
}

export function formatFcfa(n: number): string {
  return new Intl.NumberFormat("fr-FR").format(n) + " FCFA";
}

/** Heure fixe (Cotonou) pour que serveur et navigateur affichent le m\u00eame texte. */
const DATE_TZ = "Africa/Lagos";

export function formatDate(date: Date | string): string {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: DATE_TZ,
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(date));
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export function normalizePhone(phone: string): string {
  return phone.replace(/[\s\-().]/g, "").trim();
}
