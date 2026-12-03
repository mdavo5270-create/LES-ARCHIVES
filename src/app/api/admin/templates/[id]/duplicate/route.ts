import { NextRequest, NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { slugify } from "@/lib/utils";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdminPermission("templates.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const { id } = await params;
  const source = await prisma.template.findUnique({ where: { id } });
  if (!source) return NextResponse.json({ error: "Introuvable" }, { status: 404 });

  const copySlug = slugify(`${source.slug}-copie-${Date.now().toString().slice(-4)}`);
  const created = await prisma.template.create({
    data: {
      name: `${source.name} (Copie)`,
      slug: copySlug,
      description: source.description,
      categoryId: source.categoryId,
      imageUrl: source.imageUrl,
      originalFileKey: source.originalFileKey,
      fields: source.fields as object,
      layout: source.layout ? (source.layout as object) : undefined,
      keywords: source.keywords,
      temporaryPrice: source.temporaryPrice,
      permanentPrice: source.permanentPrice,
      isPublished: false,
      isVisible: source.isVisible,
      order: source.order + 1,
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: admin.id,
      action: "TEMPLATE_DUPLICATED",
      entity: "Template",
      entityId: created.id,
      details: { sourceId: id, name: created.name },
    },
  });

  return NextResponse.json({ success: true, template: created });
}
