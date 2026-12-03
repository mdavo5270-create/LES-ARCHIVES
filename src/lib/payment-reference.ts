import crypto from "crypto";

export function paymentReferenceKey(reference: string | undefined | null): string | null {
  const normalized = reference?.normalize("NFKC").trim().toLocaleUpperCase("en-US");
  if (!normalized) return null;
  return crypto.createHash("sha256").update(normalized).digest("hex");
}
