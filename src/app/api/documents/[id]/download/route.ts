import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { TemplateField } from "@/types";

/**
 * Régénère le PDF à la volée à partir des fieldValues stockés.
 * En production : servir le fichier stocké (S3).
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

  const fieldValues = doc.fieldValues as Record<string, string>;
  const fields = (doc.template.fields as TemplateField[]) || [];

  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595, 842]);
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let y = 780;
  page.drawText(doc.template.name, {
    x: 50,
    y,
    size: 18,
    font: fontBold,
    color: rgb(0.2, 0.15, 0.1),
  });
  y -= 40;

  for (const field of fields) {
    const value = fieldValues[field.key] || "—";
    page.drawText(`${field.label} :`, {
      x: 50,
      y,
      size: 11,
      font: fontBold,
      color: rgb(0.3, 0.3, 0.3),
    });
    y -= 18;
    const lines = String(value).match(/.{1,80}/g) || [String(value)];
    for (const line of lines) {
      page.drawText(line, {
        x: 50,
        y,
        size: 11,
        font,
        color: rgb(0.1, 0.1, 0.1),
      });
      y -= 16;
    }
    y -= 12;
    if (y < 60) break;
  }

  page.drawText(
    `Généré le ${new Date(doc.createdAt).toLocaleString("fr-FR")} — LES ARCHIVES`,
    { x: 50, y: 30, size: 8, font, color: rgb(0.5, 0.5, 0.5) }
  );

  const pdfBytes = await pdfDoc.save();

  return new NextResponse(Buffer.from(pdfBytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${doc.title.replace(/[^a-zA-Z0-9-_ ]/g, "")}.pdf"`,
    },
  });
}
