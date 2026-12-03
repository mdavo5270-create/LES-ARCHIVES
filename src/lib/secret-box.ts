import crypto from "crypto";

/**
 * Chiffrement AES-256-GCM des secrets stockés en base (ex: secret TOTP).
 * Rétro-compatible : une valeur sans préfixe "enc:v1:" est considérée comme du clair
 * (anciens enregistrements) et sera rechiffrée à la prochaine écriture.
 */
const PREFIX = "enc:v1:";

function key(): Buffer {
  const raw = process.env.DATA_ENCRYPTION_KEY || process.env.NEXTAUTH_SECRET;
  if (!raw || raw.length < 32) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("DATA_ENCRYPTION_KEY (ou NEXTAUTH_SECRET) manquant ou trop court.");
    }
    return crypto.createHash("sha256").update("dev-only-data-key").digest();
  }
  return crypto.createHash("sha256").update(`secret-box|${raw}`).digest();
}

export function encryptSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString("base64")}:${tag.toString("base64")}:${ct.toString("base64")}`;
}

export function decryptSecret(stored: string): string {
  if (!stored.startsWith(PREFIX)) return stored;
  const [ivB64, tagB64, ctB64] = stored.slice(PREFIX.length).split(":");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key(), Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(ctB64, "base64")), decipher.final()]).toString(
    "utf8"
  );
}
