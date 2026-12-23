import { Prisma } from "@prisma/client";
import { getSetting, setSetting } from "./settings";

/** Stockage admin des mots de passe VIP (consultables dans le panel). */
const KEY = "vip_credentials";

export type VipCredentialRecord = {
  userId: string;
  siteId: string;
  identifier: string;
  password: string;
  firstName: string;
  lastName: string;
  updatedAt: string;
};

type Store = Record<string, VipCredentialRecord>;

export async function getVipCredentialsStore(): Promise<Store> {
  const raw = await getSetting<Store>(KEY, {});
  return raw && typeof raw === "object" ? raw : {};
}

export async function saveVipCredential(rec: VipCredentialRecord): Promise<void> {
  const store = await getVipCredentialsStore();
  store[rec.userId] = { ...rec, updatedAt: new Date().toISOString() };
  await setSetting(KEY, store as unknown as Prisma.InputJsonValue);
}

export async function getVipCredential(userId: string): Promise<VipCredentialRecord | null> {
  const store = await getVipCredentialsStore();
  return store[userId] || null;
}

export async function listVipCredentialsForSite(siteId: string): Promise<VipCredentialRecord[]> {
  const store = await getVipCredentialsStore();
  return Object.values(store).filter((r) => r.siteId === siteId);
}
