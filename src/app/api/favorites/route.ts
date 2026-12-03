import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  templateId: z.string(),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });

  const favorites = await prisma.favorite.findMany({
    where: { userId: user.id },
    include: {
      template: {
        select: {
          id: true,
          name: true,
          slug: true,
          description: true,
          imageUrl: true,
          temporaryPrice: true,
          permanentPrice: true,
          isPublished: true,
          isVisible: true,
          category: { select: { name: true, slug: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ favorites });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });

  try {
    const body = await req.json();
    const { templateId } = schema.parse(body);

    const existing = await prisma.favorite.findUnique({
      where: { userId_templateId: { userId: user.id, templateId } },
    });

    if (existing) {
      await prisma.favorite.delete({ where: { id: existing.id } });
      return NextResponse.json({ isFavorite: false });
    }

    const template = await prisma.template.findFirst({
      where: { id: templateId, isPublished: true },
    });
    if (!template) {
      return NextResponse.json({ error: "Template introuvable" }, { status: 404 });
    }

    await prisma.favorite.create({
      data: { userId: user.id, templateId },
    });
    return NextResponse.json({ isFavorite: true });
  } catch {
    return NextResponse.json({ error: "Données invalides" }, { status: 400 });
  }
}
