/** Lecture IP admin compatible Edge (pas de Prisma). */

const SETTING_KEY = "admin_allowed_ips";

function parseEnvIps(): string[] {
  const raw = process.env.ADMIN_ALLOWED_IPS?.trim();
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Env + Setting via PostgREST Supabase (si SERVICE_ROLE dispo).
 * Sinon uniquement ADMIN_ALLOWED_IPS.
 */
export async function getEffectiveAdminIpsEdge(): Promise<string[]> {
  const fromEnv = parseEnvIps();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return fromEnv;

  try {
    const res = await fetch(
      `${url}/rest/v1/Setting?key=eq.${encodeURIComponent(SETTING_KEY)}&select=value`,
      {
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          Accept: "application/json",
        },
      }
    );
    if (!res.ok) return fromEnv;
    const rows = (await res.json()) as Array<{ value?: unknown }>;
    const value = rows[0]?.value;
    const extra = Array.isArray(value) ? value.map(String) : [];
    return Array.from(new Set([...fromEnv, ...extra]));
  } catch {
    return fromEnv;
  }
}
