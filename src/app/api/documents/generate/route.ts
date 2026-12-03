import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { consumeTemplateGenerationQuota, hasAccessToTemplate } from "@/lib/credits";
import { prisma } from "@/lib/prisma";
import { generateDocumentPdf } from "@/lib/pdf-generator";
import { savePrivateFile } from "@/lib/storage";
import { createNotification } from "@/lib/notifications";
import { rateLimit, TOO_MANY } from "@/lib/rate-limit";
import type { TemplateField, TemplateLayout } from "@/types";

const clauseSchema = z.object({
  title: z.string().max(150),
  content: z.string().max(2000),
});

const schema = z.object({
  templateId: z.string(),
  fieldValues: z.record(z.string().max(5000)).refine((o) => Object.keys(o).length <= 100, "Trop de champs"),
  clauses: z.array(clauseSchema).max(20).optional(),
  title: z.string().min(1).max(200),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  }

  // Protège CPU et stockage : un accès temporaire ne permet pas de générer des PDF sans limite.
  if (!(await rateLimit("generate-pdf", user.id, 30, 60 * 60 * 1000))) {
    return NextResponse.json(TOO_MANY, { status: 429 });
  }

  try {
    const raw = await req.text();
    if (raw.length > 200_000) {
      return NextResponse.json({ error: "Requête trop volumineuse" }, { status: 413 });
    }
    const body = JSON.parse(raw);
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

    const fields = (template.fields as unknown as TemplateField[]) || [];
    // Seules les clés déclarées par le template sont conservées.
    const allowedKeys = new Set(fields.map((f) => f.key));
    data.fieldValues = Object.fromEntries(
      Object.entries(data.fieldValues).filter(([k]) => allowedKeys.has(k))
    );
    for (const f of fields) {
      if (f.required) {
        const val = data.fieldValues[f.key];
        if (!val || (f.type !== "table" && !val.trim())) {
          return NextResponse.json(
            { error: `Le champ « ${f.label} » est obligatoire.` },
            { status: 400 }
          );
        }
      }
    }

    const layout = (template.layout as unknown as TemplateLayout | null) || null;
    const now = new Date();

    const pdfBytes = await generateDocumentPdf({
      templateName: template.name,
      originalFileKey: template.originalFileKey,
      fields,
      layout,
      fieldValues: data.fieldValues,
      clauses: data.clauses,
      documentTitle: data.title,
      generatedAt: now,
    });

    const quota = await consumeTemplateGenerationQuota(user.id, template.id);

    const pdfKey = await savePrivateFile(
      "documents",
      `${template.slug}.pdf`,
      Buffer.from(pdfBytes)
    );

    const document = await prisma.generatedDocument.create({
      data: {
        userId: user.id,
        templateId: template.id,
        title: data.title.trim(),
        fieldValues: data.fieldValues,
        clauses: data.clauses && data.clauses.length > 0 ? data.clauses : undefined,
        pdfKey,
      },
    });

    const quotaNote =
      quota.mode === "QUOTA" && quota.max
        ? ` (${quota.used}/${quota.max} — ${quota.remaining} génération(s) restante(s))`
        : "";

    await createNotification(user.id, {
      type: "DOCUMENT",
      title: "Document PDF généré",
      message: `Votre document « ${document.title} » est prêt et archivé dans votre bibliothèque${quotaNote}.`,
      link: "/mon-compte/documents",
    });

    return NextResponse.json({
      success: true,
      document: {
        id: document.id,
        title: document.title,
        createdAt: document.createdAt,
      },
      quota,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Données invalides" }, { status: 400 });
    }
    if (error instanceof Error && error.message.includes("générations")) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("[Generate PDF]", error);
    return NextResponse.json({ error: "Erreur de génération" }, { status: 500 });
  }
}
