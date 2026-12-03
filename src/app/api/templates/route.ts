import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const category = searchParams.get("category");
  const search = searchParams.get("q")?.trim();
  const publishedOnly = searchParams.get("all") !== "true";

  const where: Record<string, unknown> = {};
  if (publishedOnly) {
    where.isPublished = true;
    where.isVisible = true;
  }
  if (category) {
    where.category = { slug: category };
  }
  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
      { keywords: { contains: search, mode: "insensitive" } },
      { category: { name: { contains: search, mode: "insensitive" } } },
    ];
  }

  const templates = await prisma.template.findMany({
    where,
    include: {
      category: { select: { id: true, name: true, slug: true } },
    },
    orderBy: [{ order: "asc" }, { name: "asc" }],
  });

  // Ne jamais exposer originalFileKey
  const safe = templates.map(({ originalFileKey: _omit, ...t }) => t);

  return NextResponse.json({ templates: safe });
}
