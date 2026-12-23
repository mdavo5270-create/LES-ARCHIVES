import type { AdminRole } from "@prisma/client";

export const ADMIN_BASE = "/vault-9k4m7x2p8q3z";

/** Accueil après connexion selon le rôle. */
export const ROLE_HOME: Record<AdminRole, string> = {
  SUPER_ADMIN: ADMIN_BASE,
  ADMIN: ADMIN_BASE,
  FINANCE_MANAGER: `${ADMIN_BASE}/p/finance`,
  CONTENT_MANAGER: `${ADMIN_BASE}/p/contenu`,
  SUPPORT_AGENT: `${ADMIN_BASE}/p/support`,
};

export const ROLE_PANEL_TITLE: Record<AdminRole, string> = {
  SUPER_ADMIN: "Console Super Admin",
  ADMIN: "Console Administration",
  FINANCE_MANAGER: "Panel Finance",
  CONTENT_MANAGER: "Panel Contenu",
  SUPPORT_AGENT: "Panel Support",
};

/**
 * Préfixes d'URL autorisés (sous ADMIN_BASE) pour chaque rôle.
 * SUPER_ADMIN court-circuite (accès total).
 * ADMIN = opérations, sans pages Super (admins, parametres, backups).
 * securite (2FA perso) est accessible à tous via COMMON.
 */
const COMMON = ["/administration/securite", "/connexion", "/recuperation"];

export const ROLE_ALLOWED_PREFIXES: Record<AdminRole, string[]> = {
  SUPER_ADMIN: ["/"],
  ADMIN: [
    "/utilisateurs",
    "/vip-sites",
    "/templates",
    "/propositions",
    "/categories",
    "/finances",
    "/recharges",
    "/transactions",
    "/tarification",
    "/achats",
    "/commercial",
    "/documents",
    "/communication",
    "/assistance",
    "/administration/journaux",
    // PAS /administration/administrateurs (Super only)
    // PAS /parametres (Super only)
    ...COMMON,
  ],
  FINANCE_MANAGER: [
    "/p/finance",
    "/finances",
    "/recharges",
    "/transactions",
    "/tarification",
    "/achats",
    "/commercial",
    "/utilisateurs",
    "/administration/journaux",
    ...COMMON,
  ],
  CONTENT_MANAGER: [
    "/p/contenu",
    "/templates",
    "/propositions",
    "/categories",
    "/documents",
    ...COMMON,
  ],
  SUPPORT_AGENT: [
    "/p/support",
    "/utilisateurs",
    "/assistance",
    "/documents",
    "/communication",
    ...COMMON,
  ],
};

export function getAdminHome(role: string | null | undefined): string {
  if (role && role in ROLE_HOME) return ROLE_HOME[role as AdminRole];
  return ROLE_HOME.ADMIN;
}

export function getPanelTitle(role: string | null | undefined): string {
  if (role && role in ROLE_PANEL_TITLE) return ROLE_PANEL_TITLE[role as AdminRole];
  return ROLE_PANEL_TITLE.ADMIN;
}

/** pathname complet (ex: /vault-.../recharges). */
export function isAdminPathAllowed(
  pathname: string,
  role: string | null | undefined
): boolean {
  const r = (role && role in ROLE_ALLOWED_PREFIXES ? role : "ADMIN") as AdminRole;
  if (r === "SUPER_ADMIN") return true;

  if (!pathname.startsWith(ADMIN_BASE)) return false;
  let sub = pathname.slice(ADMIN_BASE.length) || "/";
  if (!sub.startsWith("/")) sub = `/${sub}`;

  // Accueil racine : SUPER (déjà return) + ADMIN uniquement
  if (sub === "/" || sub === "") {
    return r === "ADMIN";
  }

  const allowed = ROLE_ALLOWED_PREFIXES[r];
  return allowed.some((prefix) => {
    // Ne jamais traiter "/" comme un wildcard pour les non-Super
    if (prefix === "/") return false;
    return (
      sub === prefix ||
      sub.startsWith(prefix + "/") ||
      sub.startsWith(prefix + "?")
    );
  });
}
