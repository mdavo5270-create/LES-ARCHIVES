import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdminPermission("vip.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
  const { id } = await params;
  const schema = z.object({
    name: z.string().min(2).max(80).optional(),
    isActive: z.boolean().optional(),
  });
  try {
    const data = schema.parse(await req.json());
    const site = await prisma.vipSite.update({
      where: { id },
      data: {
        ...(data.name ? { name: data.name.trim() } : {}),
        ...(typeof data.isActive === "boolean" ? { isActive: data.isActive } : {}),
      },
    });
    return NextResponse.json({ success: true, site });
  } catch {
    return NextResponse.json({ error: "Impossible de mettre à jour" }, { status: 400 });
  }
}
