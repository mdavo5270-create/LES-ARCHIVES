import { Prisma } from "@prisma/client";
import { getSetting, setSetting } from "./settings";

const SETTING_KEY = "admin_allowed_ips";

function parseEnvIps(): string[] {
  const raw = process.env.ADMIN_ALLOWED_IPS?.trim();
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function normalizeIp(ip: string): string | null {
  const v = ip.trim();
  if (!v) return null;
  // IPv4 simple
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(v)) return v;
  // IPv6 minimal (contient :)
  if (v.includes(":") && v.length >= 3 && v.length <= 45) return v;
  return null;
}

/** Liste effective = env + Setting (sans doublons). */
export async function getEffectiveAdminIps(): Promise<string[]> {
  const fromEnv = parseEnvIps();
  const fromDb = await getSetting<string[]>(SETTING_KEY, []);
  const dbList = Array.isArray(fromDb) ? fromDb.map(String) : [];
  return Array.from(new Set([...fromEnv, ...dbList]));
}

export async function listAdminIps(): Promise<{ env: string[]; extra: string[]; all: string[] }> {
  const env = parseEnvIps();
  const extraRaw = await getSetting<string[]>(SETTING_KEY, []);
  const extra = Array.isArray(extraRaw) ? extraRaw.map(String) : [];
  return { env, extra, all: Array.from(new Set([...env, ...extra])) };
}

export async function addAdminIp(ip: string): Promise<{ ok: boolean; error?: string; all: string[] }> {
  const normalized = normalizeIp(ip);
  if (!normalized) return { ok: false, error: "IP invalide", all: await getEffectiveAdminIps() };
  const { env, extra } = await listAdminIps();
  if (env.includes(normalized) || extra.includes(normalized)) {
    return { ok: true, all: Array.from(new Set([...env, ...extra])) };
  }
  const next = [...extra, normalized];
  await setSetting(SETTING_KEY, next as unknown as Prisma.InputJsonValue);
  return { ok: true, all: Array.from(new Set([...env, ...next])) };
}

export async function removeAdminIp(ip: string): Promise<{ ok: boolean; error?: string; all: string[] }> {
  const normalized = normalizeIp(ip);
  if (!normalized) return { ok: false, error: "IP invalide", all: await getEffectiveAdminIps() };
  const { env, extra } = await listAdminIps();
  if (env.includes(normalized) && !extra.includes(normalized)) {
    return {
      ok: false,
      error: "Cette IP est définie dans ADMIN_ALLOWED_IPS (Vercel). Retire-la des variables d'environnement.",
      all: Array.from(new Set([...env, ...extra])),
    };
  }
  const next = extra.filter((x) => x !== normalized);
  await setSetting(SETTING_KEY, next as unknown as Prisma.InputJsonValue);
  return { ok: true, all: Array.from(new Set([...env, ...next])) };
}

/**
 * Lecture Edge-compatible (middleware) via PostgREST Supabase si SERVICE_ROLE dispo.
 * Sinon uniquement les IP d'environnement.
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
        // @ts-expect-error next optional on edge fetch
        next: { revalidate: 15 },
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
