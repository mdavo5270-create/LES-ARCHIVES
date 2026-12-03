import { mkdir, readFile, writeFile, unlink, access } from "fs/promises";
import path from "path";
import crypto from "crypto";

export type StorageFolder = "templates" | "documents" | "proofs" | "images";

const STORAGE_ROOT = path.resolve(process.cwd(), "storage");

function getSupabaseStorageConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !serviceKey) return null;
  return { url, serviceKey };
}

function safeJoin(relativeKey: string): string {
  const normalized = relativeKey.replace(/\\/g, "/").replace(/^\/+/, "");
  const resolved = path.resolve(STORAGE_ROOT, normalized);
  if (!resolved.startsWith(STORAGE_ROOT + path.sep) && resolved !== STORAGE_ROOT) {
    throw new Error("Chemin de stockage invalide");
  }
  return resolved;
}

function splitKey(relativeKey: string): { bucket: string; objectPath: string } | null {
  const normalized = relativeKey.replace(/\\/g, "/").replace(/^\/+/, "");
  const slash = normalized.indexOf("/");
  if (slash <= 0) return null;
  return {
    bucket: normalized.slice(0, slash),
    objectPath: normalized.slice(slash + 1),
  };
}

export async function savePrivateFile(
  folder: StorageFolder,
  originalName: string,
  buffer: Buffer
): Promise<string> {
  const ext = path.extname(originalName).toLowerCase().replace(/[^a-z0-9.]/g, "") || ".bin";
  const filename = `${Date.now()}-${crypto.randomBytes(8).toString("hex")}${ext}`;
  const relativeKey = `${folder}/${filename}`;
  return savePrivateFileAtKey(relativeKey, buffer);
}

export async function savePrivateFileAtKey(
  relativeKey: string,
  buffer: Buffer
): Promise<string> {
  const sb = getSupabaseStorageConfig();
  const split = splitKey(relativeKey);
  if (!sb && process.env.NODE_ENV === "production") {
    throw new Error("Supabase Storage doit être configuré en production.");
  }
  if (sb && split) {
    const res = await fetch(
      `${sb.url}/storage/v1/object/${split.bucket}/${split.objectPath}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${sb.serviceKey}`,
          apikey: sb.serviceKey,
          "Content-Type": "application/octet-stream",
          "x-upsert": "true",
        },
        body: new Uint8Array(buffer),
      }
    );
    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      throw new Error(`Erreur Supabase Storage (${res.status}): ${errText}`);
    }
    return relativeKey;
  }

  const target = safeJoin(relativeKey);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, buffer);
  return relativeKey;
}

export async function readPrivateFile(relativeKey: string): Promise<Buffer | null> {
  const sb = getSupabaseStorageConfig();
  const split = splitKey(relativeKey);
  if (!sb && process.env.NODE_ENV === "production") return null;
  if (sb && split) {
    try {
      const res = await fetch(
        `${sb.url}/storage/v1/object/${split.bucket}/${split.objectPath}`,
        {
          headers: {
            Authorization: `Bearer ${sb.serviceKey}`,
            apikey: sb.serviceKey,
          },
          cache: "no-store",
        }
      );
      if (res.ok) {
        return Buffer.from(await res.arrayBuffer());
      }
    } catch {
      if (process.env.NODE_ENV === "production") return null;
      // fallback to local disk if present
    }
    if (process.env.NODE_ENV === "production") return null;
  }

  try {
    const target = safeJoin(relativeKey);
    return await readFile(target);
  } catch {
    return null;
  }
}

export async function privateFileExists(relativeKey: string): Promise<boolean> {
  const buf = await readPrivateFile(relativeKey);
  if (buf) return true;
  if (process.env.NODE_ENV === "production") return false;
  try {
    const target = safeJoin(relativeKey);
    await access(target);
    return true;
  } catch {
    return false;
  }
}

export async function deletePrivateFile(relativeKey: string): Promise<void> {
  const sb = getSupabaseStorageConfig();
  const split = splitKey(relativeKey);
  if (sb && split) {
    await fetch(`${sb.url}/storage/v1/object/${split.bucket}/${split.objectPath}`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${sb.serviceKey}`,
        apikey: sb.serviceKey,
      },
    }).catch(() => null);
  }

  try {
    const target = safeJoin(relativeKey);
    await unlink(target);
  } catch {
    // ignore if missing
  }
}
