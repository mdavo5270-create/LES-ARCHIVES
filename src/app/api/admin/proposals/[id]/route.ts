import { NextRequest, NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/auth";
import { getProposal } from "@/lib/proposals";
import { readPrivateFile } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdminPermission("templates.view");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  const { id } = await params;
  const row = await getProposal(id);
  if (!row) return NextResponse.json({ error: "Introuvable" }, { status: 404 });
  const buf = await readPrivateFile(row.fileKey);
  if (!buf) return NextResponse.json({ error: "Fichier absent" }, { status: 404 });
  const name = row.fileName.replace(/[^\w.\- ]+/g, "_").slice(0, 120) || "document";
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
