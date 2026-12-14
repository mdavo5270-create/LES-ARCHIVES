import type { Prisma } from "@prisma/client";
import type { NotificationType } from "@prisma/client";
import { getSetting, setSetting } from "@/lib/settings";

export const PREF_KEYS = [
  "recharge",
  "purchase",
  "document",
  "expiration",
  "announce",
  "support",
] as const;

export type PrefKey = (typeof PREF_KEYS)[number];

export const PREF_LABELS: Record<PrefKey, string> = {
  recharge: "Recharges validées",
  purchase: "Achats de documents",
  document: "PDF générés",
  expiration: "Accès qui expirent",
  announce: "Annonces",
  support: "Réponses du support",
};

const TYPE_TO_PREF: Partial<Record<NotificationType, PrefKey>> = {
  RECHARGE: "recharge",
  PURCHASE: "purchase",
  DOCUMENT: "document",
  EXPIRATION: "expiration",
  ANNOUNCEMENT: "announce",
  ASSISTANCE: "support",
};

function defaults(): Record<PrefKey, boolean> {
  return {
    recharge: true,
    purchase: true,
    document: true,
    expiration: true,
    announce: true,
    support: true,
  };
}

function key(userId: string) {
  return `tg_prefs:${userId}`;
}

export async function getTelegramPrefs(userId: string): Promise<Record<PrefKey, boolean>> {
  const raw = await getSetting<Partial<Record<PrefKey, boolean>>>(key(userId), {});
  return { ...defaults(), ...raw };
}

export async function toggleTelegramPref(userId: string, pref: PrefKey) {
  const current = await getTelegramPrefs(userId);
  current[pref] = !current[pref];
  await setSetting(key(userId), current as unknown as Prisma.InputJsonValue);
  return current;
}

export async function setAllTelegramPrefs(userId: string, on: boolean) {
  const current = defaults();
  for (const k of PREF_KEYS) current[k] = on;
  await setSetting(key(userId), current as unknown as Prisma.InputJsonValue);
  return current;
}

export function prefAllows(type: NotificationType | undefined, prefs: Record<PrefKey, boolean>) {
  const mapped = type ? TYPE_TO_PREF[type] : undefined;
  if (!mapped) return true;
  return prefs[mapped] !== false;
}

export function isPrefKey(value: string): value is PrefKey {
  return (PREF_KEYS as readonly string[]).includes(value);
}
