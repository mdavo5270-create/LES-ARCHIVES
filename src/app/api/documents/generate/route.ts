import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { getCurrentUser } from "@/lib/auth";
import { hasAccessToTemplate } from "@/lib/credits";
import { prisma } from "@/lib/prisma";
import type { TemplateField } from "@/types";

const schema = z.object({
  templateId: z.string(),
  fieldValues: z.record(z.string()),
  title: z.string().min(1).max(200),
});

/**
 * Génération PDF basique.
 * En production, on chargera le fichier original du template (originalFileKey)
 * et on injectera les valeurs dans les champs/placeholders.
 * Ici : génération d'un PDF propre à partir des champs.
 */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const data = schema.parse(body);

    const template = await prisma.template.findUnique({
      where: { id: data.templateId },
    });
    if (!template || !template.isPublished) {
      return NextResponse.json({ error: "Template introuvable" }, { status: 404 });
    }

    const access = await hasAccessToTemplate(user.id, template.id);
    if (!access.hasAccess) {
      return NextResponse.json(
        { error: "Vous n'avez pas d'accès valide à ce template" },
        { status: 403 }
      );
    }

    // Génération PDF simple
    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([595, 842]); // A4
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    let y = 780;
    page.drawText(template.name, {
      x: 50,
      y,
      size: 18,
      font: fontBold,
      color: rgb(0.2, 0.15, 0.1),
    });
    y -= 40;

    const fields = (template.fields as TemplateField[]) || [];
    for (const field of fields) {
      const value = data.fieldValues[field.key] || "—";
      page.drawText(`${field.label} :`, {
        x: 50,
        y,
        size: 11,
        font: fontBold,
        color: rgb(0.3, 0.3, 0.3),
      });
      y -= 18;
      // Wrap simple
      const lines = value.match(/.{1,80}/g) || [value];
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

    page.drawText(`Généré le ${new Date().toLocaleString("fr-FR")} — LES ARCHIVES`, {
      x: 50,
      y: 30,
      size: 8,
      font,
      color: rgb(0.5, 0.5, 0.5),
    });

    const pdfBytes = await pdfDoc.save();
    // En production : stocker sur S3 / disque et garder la clé
    // Ici on stocke en base64 dans un champ temporaire (pour démo)
    const pdfKey = `doc_${user.id}_${Date.now()}.pdf`;

    // Pour la démo on pourrait écrire sur disque, mais on garde juste la référence
    const document = await prisma.generatedDocument.create({
      data: {
        userId: user.id,
        templateId: template.id,
        title: data.title,
        fieldValues: data.fieldValues,
        pdfKey,
      },
    });

    // Stocker le PDF en mémoire côté serveur n'est pas idéal.
    // On retourne aussi le PDF en base64 pour téléchargement immédiat,
    // et on pourra améliorer le stockage plus tard.
    const base64 = Buffer.from(pdfBytes).toString("base64");

    return NextResponse.json({
      success: true,
      document: {
        id: document.id,
        title: document.title,
        createdAt: document.createdAt,
      },
      // Pour téléchargement immédiat en démo
      pdfBase64: base64,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Données invalides" }, { status: 400 });
    }
    console.error("[Generate PDF]", error);
    return NextResponse.json({ error: "Erreur de génération" }, { status: 500 });
  }
}
