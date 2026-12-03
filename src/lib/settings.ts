import { prisma } from "./prisma";
import { Prisma } from "@prisma/client";

export const DEFAULT_PAYMENT_INSTRUCTIONS = {
  provider: "MTN Mobile Money / Moov Money / Celtiis Cash",
  accountNumber: "+229 97 00 00 00",
  accountName: "LES ARCHIVES",
  instructions:
    "Effectuez le dépôt Mobile Money du montant exact du pack choisi, puis indiquez la référence de transaction (ou joignez la capture/reçu) ci-dessous.",
};

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const row = await prisma.setting.findUnique({ where: { key } });
  if (!row) return fallback;
  return row.value as T;
}

export async function setSetting(key: string, value: Prisma.InputJsonValue) {
  return prisma.setting.upsert({
    where: { key },
    update: { value },
    create: { key, value },
  });
}

export async function getFcfaPerCredit(): Promise<number> {
  const val = await getSetting<number>("fcfa_per_credit", 100);
  return typeof val === "number" && val > 0 ? val : 100;
}

export async function getTemporaryHours(): Promise<number> {
  const val = await getSetting<number>("temporary_access_hours", 24);
  return typeof val === "number" && val > 0 ? val : 24;
}

export async function getPaymentInstructions() {
  return getSetting("payment_instructions", DEFAULT_PAYMENT_INSTRUCTIONS);
}

export async function getAllowCustomRecharge(): Promise<boolean> {
  const val = await getSetting<boolean>("allow_custom_recharge", true);
  return Boolean(val);
}
