import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import {
  assertCategoryAccess,
  categoryIdWhere,
  getAdminCategoryScope,
} from "@/lib/admin-scope";
import { getAdminHome } from "@/lib/admin-routes";
import { prisma } from "@/lib/prisma";
import { TemplateForm } from "../TemplateForm";
import type { TemplateField, TemplateLayout } from "@/types";

export default async function AdminEditTemplatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const admin = await requireAdminPermission("templates.manage");
  if (!admin) redirect(getAdminHome(null));

  const { id } = await params;
  const scope = await getAdminCategoryScope(admin);
  const [template, categories] = await Promise.all([
    prisma.template.findUnique({ where: { id } }),
    prisma.category.findMany({
      where: categoryIdWhere(scope),
      orderBy: [{ order: "asc" }, { name: "asc" }],
      select: { id: true, name: true },
    }),
  ]);

  if (!template) notFound();
  const access = await assertCategoryAccess(admin, template.categoryId);
  if (!access.ok) redirect("/vault-9k4m7x2p8q3z/templates");

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <Link href="/vault-9k4m7x2p8q3z/templates" className="btn-back">
        ← Retour aux templates
      </Link>
      <h1 className="text-2xl font-serif mt-2 mb-6">Modifier : {template.name}</h1>
      <TemplateForm
        categories={categories}
        initial={{
          id: template.id,
          name: template.name,
          slug: template.slug,
          description: template.description,
          keywords: template.keywords,
          categoryId: template.categoryId,
          imageUrl: template.imageUrl,
          originalFileKey: template.originalFileKey,
          temporaryPrice: template.temporaryPrice,
          temporaryMaxGenerations: template.temporaryMaxGenerations,
          pack2Price: template.pack2Price,
          pack2MaxGenerations: template.pack2MaxGenerations,
          permanentPrice: template.permanentPrice,
          isPublished: template.isPublished,
          isVisible: template.isVisible,
          order: template.order,
          fields: (template.fields as unknown as TemplateField[]) || [],
          layout: (template.layout as unknown as TemplateLayout | null) || null,
        }}
      />
    </div>
  );
}
