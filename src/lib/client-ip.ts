/**
 * Adresse IP du client (compatible Edge runtime).
 * Ne fait pas confiance à la première valeur de X-Forwarded-For (falsifiable par le client).
 * Définissez TRUSTED_IP_HEADER (ex: "x-real-ip", "cf-connecting-ip", "x-vercel-forwarded-for")
 * selon votre reverse proxy. À défaut : x-real-ip, puis la DERNIÈRE entrée de X-Forwarded-For
 * (celle ajoutée par le proxy le plus proche).
 */
export function getClientIp(headers: Headers): string {
  const custom = process.env.TRUSTED_IP_HEADER?.toLowerCase();
  if (custom) {
    const v = headers.get(custom)?.split(",")[0]?.trim();
    if (v) return v;
  }
  const real = headers.get("x-real-ip")?.trim();
  if (real) return real;
  const fwd = headers.get("x-forwarded-for");
  if (fwd) {
    const parts = fwd.split(",").map((s) => s.trim()).filter(Boolean);
    if (parts.length) return parts[parts.length - 1];
  }
  return "unknown";
}
