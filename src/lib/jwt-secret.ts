/**
 * Clés de signature des sessions (compatible Edge runtime : aucun import Node).
 * - Échoue (fail closed) en production si NEXTAUTH_SECRET est absent ou faible.
 * - Une clé distincte est dérivée par usage, afin qu'un jeton utilisateur ne
 *   puisse jamais être accepté comme jeton administrateur (et inversement).
 */
const DEV_FALLBACK = "dev-only-insecure-secret-never-use-in-production-0123456789";

export type JwtPurpose = "user" | "admin";

export const JWT_AUDIENCE: Record<JwtPurpose, string> = {
  user: "archives-user",
  admin: "archives-admin",
};

export function getJwtKey(purpose: JwtPurpose): Uint8Array {
  const raw = process.env.NEXTAUTH_SECRET;
  const weak = !raw || raw.length < 32 || raw.toLowerCase().startsWith("change-me");
  if (weak && process.env.NODE_ENV === "production") {
    throw new Error(
      "NEXTAUTH_SECRET manquant ou trop faible (32 caractères minimum, valeur d'exemple interdite)."
    );
  }
  return new TextEncoder().encode(`${weak ? DEV_FALLBACK : raw}|${purpose}`);
}
