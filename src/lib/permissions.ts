import type { AdminRole } from "@prisma/client";

export type AdminPermission =
  | "dashboard.view"
  | "users.view"
  | "users.manage"
  | "templates.view"
  | "templates.manage"
  | "categories.manage"
  | "finances.view"
  | "finances.manage"
  | "commercial.view"
  | "documents.view"
  | "documents.manage"
  | "communication.manage"
  | "support.view"
  | "support.manage"
  | "admins.manage"
  | "audit.view"
  | "security.manage"
  | "settings.manage"
  | "backups.manage"
  | "vip.manage";

export const ALL_PERMISSIONS: AdminPermission[] = [
  "dashboard.view",
  "users.view",
  "users.manage",
  "templates.view",
  "templates.manage",
  "categories.manage",
  "finances.view",
  "finances.manage",
  "commercial.view",
  "documents.view",
  "documents.manage",
  "communication.manage",
  "support.view",
  "support.manage",
  "admins.manage",
  "audit.view",
  "security.manage",
  "settings.manage",
  "backups.manage",
  "vip.manage",
];

/** Permissions réservées exclusivement au Super Administrateur. */
export const SUPER_ONLY_PERMISSIONS: AdminPermission[] = [
  "admins.manage",
  "security.manage",
  "settings.manage",
  "backups.manage",
  "vip.manage",
];

export const ADMIN_ROLE_LABELS: Record<AdminRole, string> = {
  SUPER_ADMIN: "Super administrateur",
  ADMIN: "Administrateur",
  FINANCE_MANAGER: "Gestionnaire financier",
  CONTENT_MANAGER: "Gestionnaire de contenu",
  SUPPORT_AGENT: "Support client",
};

/**
 * Hiérarchie claire :
 * - SUPER_ADMIN : tout (équipe, config plateforme, sécurité, backups)
 * - ADMIN : opérations quotidiennes (users, contenu, finance, support…)
 *   sans jamais gérer les autres admins ni la config globale
 * - Rôles métier : périmètres étroits
 */
export const ROLE_DEFAULT_PERMISSIONS: Record<AdminRole, AdminPermission[]> = {
  SUPER_ADMIN: ALL_PERMISSIONS,
  ADMIN: [
    "dashboard.view",
    "users.view",
    "users.manage",
    "templates.view",
    "templates.manage",
    "categories.manage",
    "finances.view",
    "finances.manage",
    "commercial.view",
    "documents.view",
    "documents.manage",
    "communication.manage",
    "support.view",
    "support.manage",
    "audit.view",
    // PAS : admins.manage, settings.manage, security.manage, backups.manage
  ],
  FINANCE_MANAGER: [
    "dashboard.view",
    "users.view",
    "finances.view",
    "finances.manage",
    "commercial.view",
    "audit.view",
  ],
  CONTENT_MANAGER: [
    "dashboard.view",
    "templates.view",
    "templates.manage",
    "categories.manage",
    "documents.view",
  ],
  SUPPORT_AGENT: [
    "dashboard.view",
    "users.view",
    "users.manage",
    "support.view",
    "support.manage",
    "documents.view",
    "communication.manage",
  ],
};

export function getEffectivePermissions(
  adminRole: AdminRole | null | undefined,
  customPermissions?: unknown
): Set<AdminPermission> {
  if (adminRole === "SUPER_ADMIN") {
    return new Set(ALL_PERMISSIONS);
  }
  const base = adminRole ? ROLE_DEFAULT_PERMISSIONS[adminRole] : ROLE_DEFAULT_PERMISSIONS.ADMIN;
  const set = new Set<AdminPermission>(base);
  if (Array.isArray(customPermissions)) {
    for (const p of customPermissions) {
      if (typeof p === "string" && ALL_PERMISSIONS.includes(p as AdminPermission)) {
        set.add(p as AdminPermission);
      }
    }
  }
  // Impossible d'élever un non-Super vers les droits Super, même via permissions custom.
  for (const p of SUPER_ONLY_PERMISSIONS) {
    set.delete(p);
  }
  return set;
}

export function hasAdminPermission(
  admin: { adminRole?: AdminRole | null; permissions?: unknown },
  permission: AdminPermission
): boolean {
  return getEffectivePermissions(admin.adminRole, admin.permissions).has(permission);
}
