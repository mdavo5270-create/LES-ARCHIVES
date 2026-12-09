import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { requireAdminPermission } from "@/lib/auth";
import { assertCategoryAccess } from "@/lib/admin-scope";
import { prisma } from "@/lib/prisma";
import { slugify } from "@/lib/utils";
import { savePrivateFile } from "@/lib/storage";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdminPermission("templates.view");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const { id } = await params;
  const template = await prisma.template.findUnique({
    where: { id },
    include: { category: true },
  });
  if (!template) return NextResponse.json({ error: "Introuvable" }, { status: 404 });

  const access = await assertCategoryAccess(admin, template.categoryId);
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: 403 });

  return NextResponse.json({ template });
}

const ALLOWED_IMG_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const ALLOWED_TPL_MIME = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdminPermission("templates.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const { id } = await params;
  const existing = await prisma.template.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Introuvable" }, { status: 404 });

  const existingAccess = await assertCategoryAccess(admin, existing.categoryId);
  if (!existingAccess.ok) {
    return NextResponse.json({ error: existingAccess.error }, { status: 403 });
  }

  try {
    const contentType = req.headers.get("content-type") || "";
    const updateData: Record<string, unknown> = {};

    if (contentType.includes("multipart/form-data")) {
      const fd = await req.formData();
      const name = String(fd.get("name") || "").trim();
      const rawSlug = String(fd.get("slug") || "").trim();
      if (name) updateData.name = name;
      if (rawSlug) updateData.slug = slugify(rawSlug);
      updateData.description = String(fd.get("description") || "").trim() || null;
      updateData.keywords = String(fd.get("keywords") || "").trim() || null;
      const categoryId = String(fd.get("categoryId") || "").trim();
      if (categoryId) updateData.categoryId = categoryId;
      updateData.temporaryPrice = parseInt(String(fd.get("temporaryPrice") || "0"), 10);
      const rawMaxGen = String(fd.get("temporaryMaxGenerations") || "").trim();
      const parsedMaxGen = rawMaxGen ? parseInt(rawMaxGen, 10) : NaN;
      updateData.temporaryMaxGenerations =
        Number.isInteger(parsedMaxGen) && parsedMaxGen > 0 ? parsedMaxGen : null;
      const rawP2Price = String(fd.get("pack2Price") || "").trim();
      const rawP2Max = String(fd.get("pack2MaxGenerations") || "").trim();
      const p2PriceNum = rawP2Price ? parseInt(rawP2Price, 10) : NaN;
      const p2MaxNum = rawP2Max ? parseInt(rawP2Max, 10) : NaN;
      updateData.pack2Price = Number.isInteger(p2PriceNum) && p2PriceNum > 0 ? p2PriceNum : null;
      updateData.pack2MaxGenerations = Number.isInteger(p2MaxNum) && p2MaxNum > 0 ? p2MaxNum : null;
      updateData.permanentPrice = parseInt(String(fd.get("permanentPrice") || "0"), 10);
      updateData.order = parseInt(String(fd.get("order") || "0"), 10) || 0;
      updateData.isPublished = fd.get("isPublished") === "true";
      updateData.isVisible = fd.get("isVisible") !== "false";

      const fieldsRaw = String(fd.get("fields") || "[]");
      updateData.fields = JSON.parse(fieldsRaw);
      const layoutRaw = fd.get("layout");
      if (typeof layoutRaw === "string" && layoutRaw.trim()) {
        updateData.layout = JSON.parse(layoutRaw);
      }

      const imageUrlInput = String(fd.get("imageUrl") || "").trim();
      if (imageUrlInput !== existing.imageUrl) {
        updateData.imageUrl = imageUrlInput || null;
      }

      const imageFile = fd.get("imageFile");
      if (imageFile instanceof File && imageFile.size > 0) {
        if (imageFile.size > 5 * 1024 * 1024 || !ALLOWED_IMG_MIME.has(imageFile.type)) {
          return NextResponse.json(
            { error: "Image invalide (JPG, PNG, WEBP, max 5 Mo)." },
            { status: 400 }
          );
        }
        const key = await savePrivateFile(
          "images",
          imageFile.name,
          Buffer.from(await imageFile.arrayBuffer())
        );
        const filename = key.split("/").pop();
        updateData.imageUrl = `/api/files/images/${filename}`;
      }

      const originalFile = fd.get("originalFile");
      if (originalFile instanceof File && originalFile.size > 0) {
        const ext = originalFile.name.toLowerCase();
        if (
          originalFile.size > 15 * 1024 * 1024 ||
          (!ALLOWED_TPL_MIME.has(originalFile.type) &&
            !ext.endsWith(".pdf") &&
            !ext.endsWith(".docx"))
        ) {
          return NextResponse.json(
            { error: "Fichier original invalide (PDF ou DOCX, max 15 Mo)." },
            { status: 400 }
          );
        }
        updateData.originalFileKey = await savePrivateFile(
          "templates",
          originalFile.name,
          Buffer.from(await originalFile.arrayBuffer())
        );
      }
    } else {
      const body = await req.json();
      if (typeof body.name === "string") updateData.name = body.name.trim();
      if (typeof body.slug === "string") updateData.slug = slugify(body.slug);
      if (body.description !== undefined) updateData.description = body.description;
      if (body.keywords !== undefined) updateData.keywords = body.keywords;
      if (typeof body.categoryId === "string") updateData.categoryId = body.categoryId;
      if (typeof body.temporaryPrice === "number") updateData.temporaryPrice = body.temporaryPrice;
      if (body.temporaryMaxGenerations !== undefined) {
        updateData.temporaryMaxGenerations =
          typeof body.temporaryMaxGenerations === "number" && body.temporaryMaxGenerations > 0
            ? Math.floor(body.temporaryMaxGenerations)
            : null;
      }
      if (body.pack2Price !== undefined) {
        updateData.pack2Price =
          typeof body.pack2Price === "number" && body.pack2Price > 0
            ? Math.floor(body.pack2Price)
            : null;
      }
      if (body.pack2MaxGenerations !== undefined) {
        updateData.pack2MaxGenerations =
          typeof body.pack2MaxGenerations === "number" && body.pack2MaxGenerations > 0
            ? Math.floor(body.pack2MaxGenerations)
            : null;
      }
      if (typeof body.permanentPrice === "number") updateData.permanentPrice = body.permanentPrice;
      if (typeof body.order === "number") updateData.order = body.order;
      if (typeof body.isPublished === "boolean") updateData.isPublished = body.isPublished;
      if (typeof body.isVisible === "boolean") updateData.isVisible = body.isVisible;
      if (body.fields !== undefined) updateData.fields = body.fields;
      if (body.layout !== undefined) updateData.layout = body.layout;
      if (body.imageUrl !== undefined) updateData.imageUrl = body.imageUrl;
    }

    if (typeof updateData.categoryId === "string") {
      const nextCat = await assertCategoryAccess(admin, updateData.categoryId);
      if (!nextCat.ok) {
        return NextResponse.json({ error: nextCat.error }, { status: 403 });
      }
    }

    const template = await prisma.template.update({
      where: { id },
      data: updateData,
    });

    revalidateTag("catalog");

    await prisma.auditLog.create({
      data: {
        userId: admin.id,
        action: "TEMPLATE_UPDATED",
        entity: "Template",
        entityId: id,
        details: { name: template.name, isPublished: template.isPublished },
      },
    });

    return NextResponse.json({ success: true, template });
  } catch (error: unknown) {
    console.error("[Admin Update Template]", error);
    const msg = error instanceof Error ? error.message : "Erreur de mise à jour";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdminPermission("templates.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const { id } = await params;
  const existing = await prisma.template.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Introuvable" }, { status: 404 });
  const delAccess = await assertCategoryAccess(admin, existing.categoryId);
  if (!delAccess.ok) {
    return NextResponse.json({ error: delAccess.error }, { status: 403 });
  }

  const [purchaseCount, docCount] = await Promise.all([
    prisma.purchase.count({ where: { templateId: id } }),
    prisma.generatedDocument.count({ where: { templateId: id } }),
  ]);

  if (purchaseCount > 0 || docCount > 0) {
    // Archive / unpublish instead of breaking historical records
    await prisma.template.update({
      where: { id },
      data: { isPublished: false, isVisible: false },
    });
    revalidateTag("catalog");
    await prisma.auditLog.create({
      data: {
        userId: admin.id,
        action: "TEMPLATE_ARCHIVED",
        entity: "Template",
        entityId: id,
        details: { purchaseCount, docCount },
      },
    });
    return NextResponse.json({
      success: true,
      archived: true,
      message: "Template dépublié et masqué (des achats ou documents y sont déjà liés).",
    });
  }

  await prisma.favorite.deleteMany({ where: { templateId: id } });
  await prisma.template.delete({ where: { id } });
  revalidateTag("catalog");
  await prisma.auditLog.create({
    data: {
      userId: admin.id,
      action: "TEMPLATE_DELETED",
      entity: "Template",
      entityId: id,
    },
  });

  return NextResponse.json({ success: true, deleted: true });
}
