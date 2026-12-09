import type { Prisma } from "@prisma/client";
import { getSetting, setSetting } from "@/lib/settings";

const PHONES_KEY = "banned_phones";
const USERS_KEY = "closed_user_ids";

const CLOSED_MESSAGE =
  "Ce compte a été supprimé définitivement. Il est impossible de se reconnecter ou de créer un nouveau compte avec ce numéro.";

export function accountClosedMessage() {
  return CLOSED_MESSAGE;
}

async function readList(key: string): Promise<string[]> {
  const raw = await getSetting<unknown>(key, []);
  if (!Array.isArray(raw)) return [];
  return raw.filter((x): x is string => typeof x === "string" && x.length > 0);
}

export async function isPhoneBanned(phone: string): Promise<boolean> {
  const list = await readList(PHONES_KEY);
  return list.includes(phone);
}

export async function isUserClosed(userId: string): Promise<boolean> {
  const list = await readList(USERS_KEY);
  return list.includes(userId);
}

/** Garde le numéro et l'identifiant interdits, même si la ligne utilisateur disparaît plus tard. */
export async function banIdentity(userId: string, phone: string): Promise<void> {
  const phones = new Set(await readList(PHONES_KEY));
  const users = new Set(await readList(USERS_KEY));
  if (phone) phones.add(phone);
  if (userId) users.add(userId);
  await setSetting(PHONES_KEY, Array.from(phones) as unknown as Prisma.InputJsonValue);
  await setSetting(USERS_KEY, Array.from(users) as unknown as Prisma.InputJsonValue);
}
