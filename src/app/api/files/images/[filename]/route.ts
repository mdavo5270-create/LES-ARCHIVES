import { NextRequest, NextResponse } from "next/server";
import path from "path";
import { readPrivateFile } from "@/lib/storage";

const MIME_MAP: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ filename: string }> }
) {
  const { filename } = await params;
  const cleanName = path.basename(filename);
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
      "Cache-Control": "public, s-maxage=31536000, max-age=86400, immutable",
    },
  });
}
