import type { AdminRole } from "@prisma/client";
import { getSetting, setSetting } from "@/lib/settings";
import type { Prisma } from "@prisma/client";

const SCOPE_KEY = (userId: string) => `admin_categories:${userId}`;

export type AdminLike = {
  id: string;
  adminRole?: AdminRole | string | null;
};

/**
 * null  = aucune restriction (voit tout)
 * string[] = uniquement ces categoryId (peut être vide = rien)
 *
 * CONTENT_MANAGER : toujours restreint (liste assignée, vide si non configuré).
 * SUPER_ADMIN / ADMIN : toujours null (tout).
 * Autres rôles : null (ils n'ont normalement pas templates.view).
 */
export async function getAdminCategoryScope(
  admin: AdminLike
): Promise<string[] | null> {
  const role = admin.adminRole ?? "ADMIN";
  if (role === "SUPER_ADMIN" || role === "ADMIN") return null;
  if (role !== "CONTENT_MANAGER") return null;

  const raw = await getSetting<unknown>(SCOPE_KEY(admin.id), null);
  if (!Array.isArray(raw)) return [];
  return raw.filter((x): x is string => typeof x === "string" && x.length > 0);
}

export async function setAdminCategoryScope(
  userId: string,
  categoryIds: string[]
): Promise<void> {
  const cleaned = Array.from(
    new Set(categoryIds.filter((x) => typeof x === "string" && x.length > 0))
  );
  await setSetting(
    SCOPE_KEY(userId),
    cleaned as unknown as Prisma.InputJsonValue
  );
}

export async function getAdminCategoryScopesMap(
  userIds: string[]
): Promise<Record<string, string[]>> {
  const out: Record<string, string[]> = {};
  await Promise.all(
    userIds.map(async (id) => {
      const raw = await getSetting<unknown>(SCOPE_KEY(id), null);
      out[id] = Array.isArray(raw)
        ? raw.filter((x): x is string => typeof x === "string" && x.length > 0)
        : [];
    })
  );
  return out;
}

/** Filtre Prisma pour templates / documents liés à une catégorie. */
export function templateCategoryWhere(scope: string[] | null):
  | Record<string, never>
  | { categoryId: { in: string[] } } {
  if (scope === null) return {};
  return { categoryId: { in: scope } };
}

export function categoryIdWhere(scope: string[] | null):
  | Record<string, never>
  | { id: { in: string[] } } {
  if (scope === null) return {};
  return { id: { in: scope } };
}

export function isCategoryAllowed(
  scope: string[] | null,
  categoryId: string
): boolean {
  if (scope === null) return true;
  return scope.includes(categoryId);
}

export async function assertCategoryAccess(
  admin: AdminLike,
  categoryId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const scope = await getAdminCategoryScope(admin);
  if (!isCategoryAllowed(scope, categoryId)) {
    return {
      ok: false,
      error: "Cette catégorie n'est pas dans ton périmètre d'accès.",
    };
  }
  return { ok: true };
}
