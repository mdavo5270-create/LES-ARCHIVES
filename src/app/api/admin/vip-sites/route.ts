import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { slugifyVip } from "@/lib/vip";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await requireAdminPermission("vip.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  const sites = await prisma.vipSite.findMany({
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { users: true } } },
  });
  return NextResponse.json({
    sites: sites.map((s) => ({
      id: s.id,
      name: s.name,
      slug: s.slug,
      isActive: s.isActive,
      userCount: s._count.users,
      urlPath: `/v/${s.slug}`,
      createdAt: s.createdAt.toISOString(),
    })),
  });
}

const createSchema = z.object({
  name: z.string().min(2).max(80),
  slug: z.string().min(2).max(48).optional(),
});

export async function POST(req: NextRequest) {
  const admin = await requireAdminPermission("vip.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  try {
    const body = await req.json();
    const data = createSchema.parse(body);
    const slug = slugifyVip(data.slug || data.name);
    if (!slug) return NextResponse.json({ error: "Slug invalide" }, { status: 400 });
    const exists = await prisma.vipSite.findUnique({ where: { slug } });
    if (exists) {
      return NextResponse.json({ error: "Ce nom d'URL est déjà pris." }, { status: 409 });
    }
    const site = await prisma.vipSite.create({
      data: { name: data.name.trim(), slug, isActive: true },
    });
    await prisma.auditLog.create({
      data: {
        userId: admin.id,
        action: "VIP_SITE_CREATED",
        entity: "VipSite",
        entityId: site.id,
        details: { name: site.name, slug: site.slug },
      },
    });
    return NextResponse.json({
      success: true,
      site: { ...site, urlPath: `/v/${site.slug}` },
    });
  } catch (e) {
    if (e instanceof z.ZodError) {
      return NextResponse.json({ error: "Données invalides" }, { status: 400 });
    }
    return NextResponse.json({ error: "Erreur" }, { status: 500 });
  }
}
