import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyPassword, createSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { slugifyVip } from "@/lib/vip";

const schema = z.object({
  slug: z.string().min(2).max(48),
  identifier: z.string().min(5).max(30),
  password: z.string().min(6).max(120),
});

export async function POST(req: NextRequest) {
  try {
    const data = schema.parse(await req.json());
    const slug = slugifyVip(data.slug);
    const site = await prisma.vipSite.findFirst({ where: { slug, isActive: true } });
    if (!site) {
      return NextResponse.json({ error: "Espace VIP introuvable ou désactivé." }, { status: 404 });
    }

    const identifier = data.identifier.trim().toUpperCase();
    const user = await prisma.user.findUnique({ where: { identifier } });
    if (!user || user.vipSiteId !== site.id) {
      return NextResponse.json({ error: "Identifiant ou mot de passe incorrect." }, { status: 401 });
    }
    if (user.isBlocked) {
      return NextResponse.json({ error: "Ce compte VIP est suspendu." }, { status: 403 });
    }
    const valid = await verifyPassword(data.password, user.passwordHash);
    if (!valid) {
      return NextResponse.json({ error: "Identifiant ou mot de passe incorrect." }, { status: 401 });
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
    await createSession(user.id, user.identifier, user.role, {
      vipSiteId: site.id,
      vipSlug: site.slug,
    });

    return NextResponse.json({
      success: true,
      redirectTo: `/v/${site.slug}/templates`,
      user: {
        identifier: user.identifier,
        firstName: user.firstName,
        lastName: user.lastName,
        siteName: site.name,
      },
    });
  } catch (e) {
    if (e instanceof z.ZodError) {
      return NextResponse.json({ error: "Données invalides" }, { status: 400 });
    }
    return NextResponse.json({ error: "Erreur de connexion" }, { status: 500 });
  }
}
