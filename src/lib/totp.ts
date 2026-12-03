import crypto from "crypto";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function generateTotpSecret(length = 20): string {
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += BASE32_ALPHABET[bytes[i] & 31]; // 256 est multiple de 32 : aucun biais
  }
  return out;
}

function base32ToBuffer(base32: string): Buffer {
  const clean = base32.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];

  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function generateTotpCode(secret: string, timeStepOffset = 0): string {
  const key = base32ToBuffer(secret);
  const counter = Math.floor(Date.now() / 1000 / 30) + timeStepOffset;
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  buf.writeUInt32BE(counter >>> 0, 4);

  const hmac = crypto.createHmac("sha1", key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    (((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff)) %
    1000000;

  return String(code).padStart(6, "0");
}

/**
 * Retourne le pas TOTP (compteur de 30 s) correspondant au code, ou null s'il est invalide.
 * Le pas permet à l'appelant d'interdire le rejeu d'un code déjà utilisé.
 */
export function verifyTotpCode(secret: string, token: string): number | null {
  const clean = token.replace(/\s+/g, "").trim();
  if (!/^\d{6}$/.test(clean)) return null;
  const currentStep = Math.floor(Date.now() / 1000 / 30);
  let found: number | null = null;
  for (let offset = -1; offset <= 1; offset++) {
    const expected = generateTotpCode(secret, offset);
    // Pas de sortie anticipée : temps constant sur les 3 fenêtres.
    if (crypto.timingSafeEqual(Buffer.from(clean), Buffer.from(expected))) {
      found = currentStep + offset;
    }
  }
  return found;
}

export function buildOtpAuthUri(identifier: string, secret: string): string {
  const issuer = encodeURIComponent("LES ARCHIVES ADMIN");
  const account = encodeURIComponent(identifier);
  return `otpauth://totp/${issuer}:${account}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
}
