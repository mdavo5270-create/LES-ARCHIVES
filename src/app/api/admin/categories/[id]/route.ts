import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminPermission } from "@/lib/auth";
import { assertCategoryAccess, getAdminCategoryScope } from "@/lib/admin-scope";
import { prisma } from "@/lib/prisma";
import { slugify } from "@/lib/utils";

const patchSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  description: z.string().max(300).nullable().optional(),
  imageUrl: z.string().max(400).nullable().optional(),
  icon: z.string().max(40).nullable().optional(),
  order: z.number().int().optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdminPermission("categories.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const { id } = await params;
  const access = await assertCategoryAccess(admin, id);
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: 403 });

  try {
    const body = await req.json();
    const data = patchSchema.parse(body);

    const category = await prisma.category.update({
      where: { id },
      data: {
        ...(data.name ? { name: data.name.trim(), slug: slugify(data.name) } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.imageUrl !== undefined ? { imageUrl: data.imageUrl } : {}),
        ...(data.icon !== undefined ? { icon: data.icon } : {}),
        ...(data.order !== undefined ? { order: data.order } : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      },
    });

    return NextResponse.json({ success: true, category });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Erreur";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdminPermission("categories.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const scope = await getAdminCategoryScope(admin);
  if (scope !== null) {
    return NextResponse.json(
      { error: "Suppression de catégorie réservée au Super Admin / Admin." },
      { status: 403 }
    );
  }

  const { id } = await params;
  const count = await prisma.template.count({ where: { categoryId: id } });
  if (count > 0) {
    return NextResponse.json(
      { error: "Impossible de supprimer une catégorie contenant des templates." },
      { status: 400 }
    );
  }

  await prisma.category.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
