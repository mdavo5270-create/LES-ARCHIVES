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

  const [user, template] = await Promise.all([
    getCurrentUser(),
    prisma.template.findFirst({ where: { slug, isPublished: true } }),
  ]);
  if (!user) redirect("/connexion");
  if (!template) notFound();

  const [access, existingDoc] = await Promise.all([
    hasAccessToTemplate(user.id, template.id),
    docId
      ? prisma.generatedDocument.findFirst({
          where: { id: docId, userId: user.id, templateId: template.id },
        })
      : Promise.resolve(null),
  ]);
  if (!access.hasAccess) {
    redirect(`/templates/${slug}`);
  }

  let initialValues: Record<string, string> | undefined;
  let initialClauses: DocumentClause[] | undefined;
  let initialTitle: string | undefined;

  if (existingDoc) {
    initialValues = (existingDoc.fieldValues as Record<string, string>) || undefined;
    initialClauses = (existingDoc.clauses as unknown as DocumentClause[]) || undefined;
    initialTitle = existingDoc.title;
  }

  const fields = (template.fields as unknown as TemplateField[]) || [];
  const layout = (template.layout as unknown as TemplateLayout | null) || null;
  const maxGen = access.purchase?.maxGenerations ?? null;
  const remainingGen =
    maxGen !== null ? Math.max(0, maxGen - (access.purchase?.usedGenerations || 0)) : null;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
        <div>
          <Link href={`/templates/${slug}`} className="btn-back mb-2">
            ← Retour au template
          </Link>
          <h1 className="text-2xl font-serif mt-1">{template.name}</h1>
          <p className="text-sm text-archive-500">
            {access.purchase?.type === "PERMANENT"
              ? "Accès définitif — génération PDF illimitée"
              : remainingGen !== null && maxGen !== null
              ? `Pack limité — ${remainingGen} génération(s) restante(s) sur ${maxGen}`
              : `Accès temporaire — expire le ${new Date(
                  access.purchase!.expiresAt!
                ).toLocaleString("fr-FR")}`}
          </p>
        </div>
        <div className="text-xs bg-archive-100 text-archive-700 px-4 py-2 rounded-full">
          {remainingGen !== null
            ? `${remainingGen}/${maxGen} génération(s) restante(s) · PDF final sans filigrane`
            : "Aucun crédit supplémentaire débité · PDF final sans filigrane"}
        </div>
      </div>

      <EditorForm
        templateId={template.id}
        templateSlug={slug}
        templateName={template.name}
        fields={fields}
        layout={layout}
        initialValues={initialValues}
        initialClauses={initialClauses}
        initialTitle={initialTitle}
        initialRemaining={remainingGen}
        initialMaxGenerations={maxGen}
      />
    </div>
  );
}
