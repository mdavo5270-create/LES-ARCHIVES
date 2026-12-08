import { NextRequest, NextResponse } from "next/server";
import path from "path";
import { readPrivateFile } from "@/lib/storage";
import { getClientIp } from "@/lib/client-ip";
import { rateLimit, TOO_MANY } from "@/lib/rate-limit";

const MIME_MAP: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

/** Noms de fichiers générés côté serveur uniquement (timestamp-hex.ext). */
const SAFE_NAME = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,180}$/;

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ filename: string }> }
) {
  const ip = getClientIp(req.headers);
  if (!(await rateLimit("public-images", ip === "unknown" ? "anon" : ip, 120, 60 * 60 * 1000))) {
    return NextResponse.json(TOO_MANY, { status: 429 });
  }

  const { filename } = await params;
  const cleanName = path.basename(filename || "");

  if (!cleanName || !SAFE_NAME.test(cleanName)) {
    return NextResponse.json({ error: "Nom de fichier invalide" }, { status: 400 });
  }

  const ext = path.extname(cleanName).toLowerCase();
  const contentType = MIME_MAP[ext];
  if (!contentType) {
    return NextResponse.json({ error: "Format non autorisé" }, { status: 400 });
  }

  const buffer = await readPrivateFile(`images/${cleanName}`);
  if (!buffer) {
    return NextResponse.json({ error: "Image introuvable" }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": contentType,
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `inline; filename="${cleanName.replace(/"/g, "")}"`,
      "Cache-Control": "public, s-maxage=86400, max-age=3600, stale-while-revalidate=86400",
      "Referrer-Policy": "no-referrer",
    },
  });
}
