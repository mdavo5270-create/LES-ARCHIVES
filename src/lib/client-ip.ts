/**
 * Adresse IP du client (compatible Edge runtime).
 *
 * Ordre de confiance :
 * 1. TRUSTED_IP_HEADER (si défini) — première valeur
 * 2. x-vercel-forwarded-for (posé par la plateforme Vercel)
 * 3. x-real-ip
 * 4. dernière entrée de X-Forwarded-For (proxy le plus proche) — fallback
 */
export function getClientIp(headers: Headers): string {
  const custom = process.env.TRUSTED_IP_HEADER?.toLowerCase()?.trim();
  if (custom) {
    const raw = headers.get(custom);
    if (raw) {
      const v = raw.split(",")[0]?.trim();
      if (v) return v;
    }
  }

  const cf = headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf;

  const vercel = headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (vercel) return vercel;

  const real = headers.get("x-real-ip")?.trim();
  if (real) return real;

  const fwd = headers.get("x-forwarded-for");
  if (fwd) {
    const parts = fwd
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    // Première IP = client d'origine dans la chaîne classique
    if (parts.length) return parts[0];
  }

  return "unknown";
}
