import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { getCurrentUser } from "@/lib/auth";
import { rateLimit, TOO_MANY } from "@/lib/rate-limit";
import { savePrivateFile } from "@/lib/storage";
import { sniffProofType } from "@/lib/upload-check";
import { addProposal, listUserProposals } from "@/lib/proposals";
import { notifyAdminsTelegram } from "@/lib/notifications";
import { escapeHtml } from "@/lib/html";

export const dynamic = "force-dynamic";

const MAX_BYTES = 8 * 1024 * 1024;

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  const items = await listUserProposals(user.id);
  return NextResponse.json({ items });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (!(await rateLimit("proposal", user.id, 6, 24 * 60 * 60 * 1000))) {
    return NextResponse.json(TOO_MANY, { status: 429 });
  }

  const form = await req.formData();
  const title = String(form.get("title") || "").trim();
  const description = String(form.get("description") || "").trim();
  const file = form.get("file");
  if (title.length < 3 || title.length > 120) {
    return NextResponse.json({ error: "Titre : 3 à 120 caractères." }, { status: 400 });
  }
  if (description.length < 10 || description.length > 2000) {
    return NextResponse.json({ error: "Décrivez le document (10 à 2000 caractères)." }, { status: 400 });
  }
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Joignez le document (PDF ou image)." }, { status: 400 });
  }
  if (file.size <= 0 || file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Fichier trop lourd (8 Mo maximum)." }, { status: 400 });
  }

  const buf = Buffer.from(await file.arrayBuffer());
  const kind = sniffProofType(buf);
  const isDocx =
    buf.length > 4 &&
    buf[0] === 0x50 &&
    buf[1] === 0x4b &&
    buf[2] === 0x03 &&
    buf[3] === 0x04 &&
    file.name.toLowerCase().endsWith(".docx");
  if (!kind && !isDocx) {
    return NextResponse.json(
      { error: "Format non accepté. Envoyez un PDF, une image (JPG, PNG, WEBP) ou un DOCX." },
      { status: 400 }
    );
  }

  const ext = kind === "jpeg" ? ".jpg" : kind === "png" ? ".png" : kind === "webp" ? ".webp" : kind === "pdf" ? ".pdf" : ".docx";
  const storedName = `proposition${ext}`;
  const fileKey = await savePrivateFile("proofs", storedName, buf);

  try {
    const row = await addProposal({
      id: crypto.randomUUID(),
      userId: user.id,
      identifier: user.identifier,
      author: `${user.firstName} ${user.lastName}`,
      title,
      description,
      fileKey,
      fileName: file.name.slice(0, 180),
    });
    await notifyAdminsTelegram(
      `📄 <b>Proposition de document</b>\n${escapeHtml(user.identifier)} — ${escapeHtml(title)}`
    );
    return NextResponse.json({ success: true, item: row });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Erreur";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
