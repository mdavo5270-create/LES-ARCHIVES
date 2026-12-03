import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const patchSchema = z.object({
  amountFcfa: z.number().int().positive().optional(),
  credits: z.number().int().positive().optional(),
  order: z.number().int().optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdminPermission("finances.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const { id } = await params;
  try {
    const body = await req.json();
    const data = patchSchema.parse(body);
    const pkg = await prisma.creditPackage.update({
      where: { id },
      data,
    });
    return NextResponse.json({ success: true, package: pkg });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Erreur";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdminPermission("finances.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const { id } = await params;
  await prisma.creditPackage.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
