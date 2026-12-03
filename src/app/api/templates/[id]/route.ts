import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { hasAccessToTemplate } from "@/lib/credits";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const template = await prisma.template.findFirst({
    where: {
      OR: [{ id }, { slug: id }],
      isPublished: true,
      isVisible: true,
    },
    include: {
      category: { select: { id: true, name: true, slug: true } },
    },
  });

  if (!template) {
    return NextResponse.json({ error: "Template introuvable" }, { status: 404 });
  }

  const user = await getCurrentUser();
  let access: {
    hasAccess: boolean;
    purchase?: { type: string; expiresAt: Date | null };
  } = { hasAccess: false };

  if (user) {
    access = await hasAccessToTemplate(user.id, template.id);
  }

  const { originalFileKey, ...safe } = template;

  return NextResponse.json({
    template: safe,
    access,
  });
}
