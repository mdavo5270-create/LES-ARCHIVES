import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminPermission } from "@/lib/auth";
import { categoryIdWhere, getAdminCategoryScope } from "@/lib/admin-scope";
import { prisma } from "@/lib/prisma";
import { slugify } from "@/lib/utils";

const schema = z.object({
  name: z.string().min(2).max(80),
  description: z.string().max(300).optional(),
  imageUrl: z.string().max(400).optional(),
  icon: z.string().max(40).optional(),
  order: z.number().int().optional(),
  isActive: z.boolean().optional(),
});

export async function GET() {
  const admin = await requireAdminPermission("categories.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const scope = await getAdminCategoryScope(admin);
  const categories = await prisma.category.findMany({
    where: categoryIdWhere(scope),
    include: { _count: { select: { templates: true } } },
    orderBy: [{ order: "asc" }, { name: "asc" }],
  });
  return NextResponse.json({ categories });
}

export async function POST(req: NextRequest) {
  const admin = await requireAdminPermission("categories.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  // CONTENT_MANAGER scopé : pas de création de catégorie globale
  const scope = await getAdminCategoryScope(admin);
  if (scope !== null) {
    return NextResponse.json(
      { error: "Création de catégorie réservée au Super Admin / Admin." },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const data = schema.parse(body);
    const slug = slugify(data.name);

    const category = await prisma.category.create({
      data: {
        name: data.name.trim(),
        slug,
        description: data.description?.trim() || null,
        imageUrl: data.imageUrl?.trim() || null,
        icon: data.icon?.trim() || null,
        order: data.order ?? 0,
        isActive: data.isActive ?? true,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: admin.id,
        action: "CATEGORY_CREATED",
        entity: "Category",
        entityId: category.id,
        details: { name: category.name },
      },
    });

    return NextResponse.json({ success: true, category });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Erreur";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
