import { NextRequest, NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/auth";
import { acceptProposal, listProposals, rejectProposal } from "@/lib/proposals";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await requireAdminPermission("templates.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  return NextResponse.json({ items: await listProposals() });
}

export async function POST(req: NextRequest) {
  const admin = await requireAdminPermission("templates.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  const body = await req.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : "";
  const action = body?.action === "reject" ? "reject" : body?.action === "accept" ? "accept" : "";
  if (!id || !action) {
    return NextResponse.json({ error: "Action invalide" }, { status: 400 });
  }
  try {
    if (action === "reject") {
      await rejectProposal(id, admin.id);
      return NextResponse.json({ success: true });
    }
    const templateId = typeof body?.templateId === "string" ? body.templateId : "";
    if (!templateId) {
      return NextResponse.json(
        { error: "Choisissez le template publié qui correspond à ce document." },
        { status: 400 }
      );
    }
    await acceptProposal(id, templateId, admin.id);
    return NextResponse.json({ success: true });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Erreur";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
