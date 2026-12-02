import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { hasAccessToTemplate } from "@/lib/credits";
import { EditorForm } from "./EditorForm";
import type { TemplateField } from "@/types";

export default async function EditeurPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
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

  const fields = (template.fields as TemplateField[]) || [];

  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      <div className="flex items-center justify-between mb-6">
        <div>
          <Link
            href={`/templates/${slug}`}
            className="text-sm text-archive-500 underline"
          >
            ← Retour
          </Link>
          <h1 className="text-2xl font-serif mt-1">{template.name}</h1>
          <p className="text-sm text-archive-500">
            {access.purchase?.type === "PERMANENT"
              ? "Accès définitif"
              : `Accès temporaire — expire le ${new Date(
                  access.purchase!.expiresAt!
                ).toLocaleString("fr-FR")}`}
          </p>
        </div>
      </div>

      <div className="card p-6">
        <p className="text-sm text-archive-600 mb-6">
          Remplissez les champs ci-dessous. Le document conservera sa mise en page
          originale. Vous pouvez générer autant de PDF que vous souhaitez pendant la
          période d'accès (aucun crédit supplémentaire).
        </p>
        <EditorForm
          templateId={template.id}
          templateSlug={template.slug}
          templateName={template.name}
          fields={fields}
        />
      </div>
    </div>
  );
}
