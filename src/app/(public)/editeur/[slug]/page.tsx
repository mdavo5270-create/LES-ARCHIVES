import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { hasAccessToTemplate } from "@/lib/credits";
import { EditorForm } from "./EditorForm";
import type { TemplateField, TemplateLayout } from "@/types";
import type { DocumentClause } from "@/lib/pdf-generator";

export default async function EditeurPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ docId?: string }>;
}) {
  const { slug } = await params;
  const { docId } = await searchParams;

  const user = await getCurrentUser();
  if (!user) redirect("/connexion");

  const template = await prisma.template.findFirst({
    where: { slug, isPublished: true },
  });
  if (!template) notFound();

  const access = await hasAccessToTemplate(user.id, template.id);
  if (!access.hasAccess) {
    redirect(`/templates/${slug}`);
  }

  let initialValues: Record<string, string> | undefined;
  let initialClauses: DocumentClause[] | undefined;
  let initialTitle: string | undefined;

  if (docId) {
    const existingDoc = await prisma.generatedDocument.findFirst({
      where: { id: docId, userId: user.id, templateId: template.id },
    });
    if (existingDoc) {
      initialValues = (existingDoc.fieldValues as Record<string, string>) || undefined;
      initialClauses = (existingDoc.clauses as unknown as DocumentClause[]) || undefined;
      initialTitle = existingDoc.title;
    }
  }

  const fields = (template.fields as unknown as TemplateField[]) || [];
  const layout = (template.layout as unknown as TemplateLayout | null) || null;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
        <div>
          <Link
            href={`/templates/${slug}`}
            className="text-sm text-archive-500 underline"
          >
            ← Retour au template
          </Link>
          <h1 className="text-2xl font-serif mt-1">{template.name}</h1>
          <p className="text-sm text-archive-500">
            {access.purchase?.type === "PERMANENT"
              ? "Accès définitif — génération PDF illimitée"
              : `Accès temporaire — expire le ${new Date(
                  access.purchase!.expiresAt!
                ).toLocaleString("fr-FR")}`}
          </p>
        </div>
        <div className="text-xs bg-archive-100 text-archive-700 px-3 py-2 rounded-lg">
          Aucun crédit supplémentaire n&apos;est débité lors de la génération PDF.
        </div>
      </div>

      <EditorForm
        templateId={template.id}
        templateName={template.name}
        fields={fields}
        layout={layout}
        initialValues={initialValues}
        initialClauses={initialClauses}
        initialTitle={initialTitle}
      />
    </div>
  );
}
