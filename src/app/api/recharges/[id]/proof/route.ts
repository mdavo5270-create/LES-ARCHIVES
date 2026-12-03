import { NextRequest, NextResponse } from "next/server";
import path from "path";
import { getCurrentAdmin, getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { readPrivateFile } from "@/lib/storage";

const MIME_MAP: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
};

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const [user, admin] = await Promise.all([getCurrentUser(), getCurrentAdmin()]);
  if (!user && !admin) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  }

  const { id } = await params;
  const recharge = await prisma.recharge.findUnique({ where: { id } });
  if (!recharge || !recharge.proofUrl) {
    return NextResponse.json({ error: "Preuve introuvable" }, { status: 404 });
  }

  if (!admin && recharge.userId !== user?.id) {
    return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  }

  if (!recharge.proofUrl.startsWith("proofs/")) {
    return NextResponse.json({ error: "Chemin de preuve non autorisé" }, { status: 403 });
  }

  const buffer = await readPrivateFile(recharge.proofUrl);
  if (!buffer) {
    return NextResponse.json({ error: "Fichier introuvable" }, { status: 404 });
  }

  const ext = path.extname(recharge.proofUrl).toLowerCase();
  const contentType = MIME_MAP[ext] || "application/octet-stream";

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": contentType,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store",
    },
  });
}
