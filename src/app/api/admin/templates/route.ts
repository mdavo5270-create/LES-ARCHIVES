import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { requireAdminPermission } from "@/lib/auth";
import {
  assertCategoryAccess,
  getAdminCategoryScope,
  templateCategoryWhere,
} from "@/lib/admin-scope";
import { prisma } from "@/lib/prisma";
import { slugify } from "@/lib/utils";
import { savePrivateFile } from "@/lib/storage";

export async function GET() {
  const admin = await requireAdminPermission("templates.view");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const scope = await getAdminCategoryScope(admin);
  const templates = await prisma.template.findMany({
    where: templateCategoryWhere(scope),
    include: { category: true },
    orderBy: [{ order: "asc" }, { name: "asc" }],
  });
  return NextResponse.json({ templates });
}

const ALLOWED_IMG_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const ALLOWED_TPL_MIME = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

export async function POST(req: NextRequest) {
  const admin = await requireAdminPermission("templates.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  try {
    const contentType = req.headers.get("content-type") || "";
    let name = "";
    let slug = "";
    let description: string | null = null;
    let keywords: string | null = null;
    let categoryId = "";
    let temporaryPrice = 0;
    let temporaryMaxGenerations: number | null = null;
    let pack2Price: number | null = null;
    let pack2MaxGenerations: number | null = null;
    let permanentPrice = 0;
    let order = 0;
    let isPublished = false;
    let isVisible = true;
    let imageUrl: string | null = null;
    let originalFileKey = "";
    let fields: unknown = [];
    let layout: unknown = undefined;

    if (contentType.includes("multipart/form-data")) {
      const fd = await req.formData();
      name = String(fd.get("name") || "").trim();
      slug = slugify(String(fd.get("slug") || "").trim() || name);
      description = String(fd.get("description") || "").trim() || null;
      keywords = String(fd.get("keywords") || "").trim() || null;
      categoryId = String(fd.get("categoryId") || "").trim();
      temporaryPrice = parseInt(String(fd.get("temporaryPrice") || "0"), 10);
      const rawMaxGen = String(fd.get("temporaryMaxGenerations") || "").trim();
      const parsedMaxGen = rawMaxGen ? parseInt(rawMaxGen, 10) : NaN;
      temporaryMaxGenerations = Number.isInteger(parsedMaxGen) && parsedMaxGen > 0 ? parsedMaxGen : null;
      const rawP2Price = String(fd.get("pack2Price") || "").trim();
      const rawP2Max = String(fd.get("pack2MaxGenerations") || "").trim();
      const p2PriceNum = rawP2Price ? parseInt(rawP2Price, 10) : NaN;
      const p2MaxNum = rawP2Max ? parseInt(rawP2Max, 10) : NaN;
      pack2Price = Number.isInteger(p2PriceNum) && p2PriceNum > 0 ? p2PriceNum : null;
      pack2MaxGenerations = Number.isInteger(p2MaxNum) && p2MaxNum > 0 ? p2MaxNum : null;
      permanentPrice = parseInt(String(fd.get("permanentPrice") || "0"), 10);
      order = parseInt(String(fd.get("order") || "0"), 10) || 0;
      isPublished = fd.get("isPublished") === "true";
      isVisible = fd.get("isVisible") !== "false";

      const fieldsRaw = String(fd.get("fields") || "[]");
      fields = JSON.parse(fieldsRaw);
      const layoutRaw = fd.get("layout");
      if (typeof layoutRaw === "string" && layoutRaw.trim()) {
        layout = JSON.parse(layoutRaw);
      }

      const imageUrlInput = String(fd.get("imageUrl") || "").trim();
      if (imageUrlInput) imageUrl = imageUrlInput;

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
        imageUrl = `/api/files/images/${filename}`;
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
        originalFileKey = await savePrivateFile(
          "templates",
          originalFile.name,
          Buffer.from(await originalFile.arrayBuffer())
        );
      }
    } else {
      const body = await req.json();
      name = String(body.name || "").trim();
      slug = slugify(String(body.slug || "").trim() || name);
      description = body.description ? String(body.description).trim() : null;
      keywords = body.keywords ? String(body.keywords).trim() : null;
      categoryId = String(body.categoryId || "");
      temporaryPrice = Number(body.temporaryPrice || 0);
      temporaryMaxGenerations =
        typeof body.temporaryMaxGenerations === "number" && body.temporaryMaxGenerations > 0
          ? Math.floor(body.temporaryMaxGenerations)
          : null;
      pack2Price =
        typeof body.pack2Price === "number" && body.pack2Price > 0
          ? Math.floor(body.pack2Price)
          : null;
      pack2MaxGenerations =
        typeof body.pack2MaxGenerations === "number" && body.pack2MaxGenerations > 0
          ? Math.floor(body.pack2MaxGenerations)
          : null;
      permanentPrice = Number(body.permanentPrice || 0);
      order = Number(body.order || 0);
      isPublished = Boolean(body.isPublished);
      isVisible = body.isVisible !== false;
      imageUrl = body.imageUrl || null;
      originalFileKey = body.originalFileKey || "";
      fields = Array.isArray(body.fields) ? body.fields : [];
      layout = body.layout ?? undefined;
    }

    if (!name || !slug || !categoryId || temporaryPrice < 0 || permanentPrice < 0) {
      return NextResponse.json(
        { error: "Nom, catégorie et tarifs valides sont obligatoires." },
        { status: 400 }
      );
    }

    const catAccess = await assertCategoryAccess(admin, categoryId);
    if (!catAccess.ok) {
      return NextResponse.json({ error: catAccess.error }, { status: 403 });
    }

    if (!originalFileKey) {
      originalFileKey = `templates/${slug}.pdf`;
    }

    const template = await prisma.template.create({
      data: {
        name,
        slug,
        description,
        keywords,
        categoryId,
        imageUrl,
        originalFileKey,
        fields: fields as object,
        layout: layout ? (layout as object) : undefined,
        temporaryPrice,
        temporaryMaxGenerations,
        pack2Price,
        pack2MaxGenerations,
        permanentPrice,
        isPublished,
        isVisible,
        order,
      },
    });

    revalidateTag("catalog");

    await prisma.auditLog.create({
      data: {
        userId: admin.id,
        action: "TEMPLATE_CREATED",
        entity: "Template",
        entityId: template.id,
        details: { name: template.name, slug: template.slug },
      },
    });

    return NextResponse.json({ success: true, template });
  } catch (error: unknown) {
    console.error("[Admin Create Template]", error);
    const msg = error instanceof Error ? error.message : "Erreur lors de la création";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
