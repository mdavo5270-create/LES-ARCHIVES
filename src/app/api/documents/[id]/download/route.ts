import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { readPrivateFile, savePrivateFileAtKey } from "@/lib/storage";
import { generateDocumentPdf, type DocumentClause } from "@/lib/pdf-generator";
import type { TemplateField, TemplateLayout } from "@/types";

/**
 * Sert le PDF généré privé exclusivement à son propriétaire (confidentialité respectée).
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  }

  const { id } = await params;
  const doc = await prisma.generatedDocument.findFirst({
    where: { id, userId: user.id },
    include: { template: true },
  });

  if (!doc) {
    return NextResponse.json({ error: "Document introuvable" }, { status: 404 });
  }

  if (doc.status === "FLAGGED") {
    return NextResponse.json(
      {
        error: `Ce document a été signalé pour vérification${
          doc.flagReason ? ` (${doc.flagReason})` : ""
        }.`,
      },
      { status: 403 }
    );
  }

  let pdfBuffer = doc.pdfKey ? await readPrivateFile(doc.pdfKey) : null;

  if (!pdfBuffer) {
    const fieldValues = (doc.fieldValues as Record<string, string>) || {};
    const fields = (doc.template.fields as unknown as TemplateField[]) || [];
    const layout = (doc.template.layout as unknown as TemplateLayout | null) || null;
    const clauses = (doc.clauses as unknown as DocumentClause[] | null) || [];

    const pdfBytes = await generateDocumentPdf({
      templateName: doc.template.name,
      originalFileKey: doc.template.originalFileKey,
      fields,
      layout,
      fieldValues,
      clauses,
      documentTitle: doc.title,
      generatedAt: doc.createdAt,
    });
    pdfBuffer = Buffer.from(pdfBytes);

    if (doc.pdfKey && doc.pdfKey.startsWith("documents/")) {
      await savePrivateFileAtKey(doc.pdfKey, pdfBuffer).catch(() => null);
    }
  }

  const safeName = doc.title.replace(/[^a-zA-Z0-9-_ ]/g, "").trim() || "document";

  return new NextResponse(new Uint8Array(pdfBuffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${safeName}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
