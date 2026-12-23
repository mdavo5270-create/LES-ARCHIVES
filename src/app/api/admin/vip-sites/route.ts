import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  requireAdminPermission,
  generatePassword,
  hashPassword,
  generateUniqueIdentifier,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { slugifyVip } from "@/lib/vip";
import { getVipCredentialsStore, saveVipCredential } from "@/lib/vip-credentials";

export const dynamic = "force-dynamic";

async function uniqueSlug(base: string): Promise<string> {
  let slug = slugifyVip(base) || "vip";
  if (slug.length < 2) slug = "vip";
  let candidate = slug;
  let n = 2;
  while (await prisma.vipSite.findUnique({ where: { slug: candidate } })) {
    candidate = `${slug}-${n}`.slice(0, 48);
    n += 1;
    if (n > 50) {
      candidate = `${slug}-${Date.now().toString(36)}`.slice(0, 48);
      break;
    }
  }
  return candidate;
}

export async function GET() {
  const admin = await requireAdminPermission("vip.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const creds = await getVipCredentialsStore();
  const sites = await prisma.vipSite.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      users: {
        select: {
          id: true,
          identifier: true,
          firstName: true,
          lastName: true,
          isBlocked: true,
          lastLoginAt: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  return NextResponse.json({
    sites: sites.map((s) => ({
      id: s.id,
      name: s.name,
      slug: s.slug,
      isActive: s.isActive,
      userCount: s.users.length,
      urlPath: `/v/${s.slug}`,
      absoluteUrl: `https://les-archives.vercel.app/v/${s.slug}`,
      createdAt: s.createdAt.toISOString(),
      accounts: s.users.map((u) => ({
        id: u.id,
        identifier: u.identifier,
        firstName: u.firstName,
        lastName: u.lastName,
        isBlocked: u.isBlocked,
        lastLoginAt: u.lastLoginAt?.toISOString() || null,
        createdAt: u.createdAt.toISOString(),
        password: creds[u.id]?.password || null,
      })),
    })),
  });
}

/** Flux principal : prénom + nom → site + compte + identifiants stockés. */
const createSchema = z.object({
  firstName: z.string().min(1).max(60),
  lastName: z.string().min(1).max(60),
  /** Nom du site (optionnel). Défaut : « Prénom Nom ». */
  siteName: z.string().min(2).max(80).optional(),
  slug: z.string().min(2).max(48).optional(),
});

export async function POST(req: NextRequest) {
  const admin = await requireAdminPermission("vip.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  try {
    const body = await req.json();
    const data = createSchema.parse(body);
    const firstName = data.firstName.trim();
    const lastName = data.lastName.trim();
    const siteName = (data.siteName || `${firstName} ${lastName}`).trim();
    const slug = await uniqueSlug(data.slug || siteName);

    const identifier = await generateUniqueIdentifier("VIP");
    const password = generatePassword(12);
    const passwordHash = await hashPassword(password);
    const phone = `vip-${slug}-${identifier.toLowerCase()}`;

    const site = await prisma.vipSite.create({
      data: {
        name: siteName,
        slug,
        isActive: true,
        users: {
          create: {
            identifier,
            firstName,
            lastName,
            phone,
            passwordHash,
            role: "USER",
            credits: 0,
          },
        },
      },
      include: { users: true },
    });

    const user = site.users[0];
    if (!user) {
      return NextResponse.json({ error: "Compte non créé" }, { status: 500 });
    }

    await saveVipCredential({
      userId: user.id,
      siteId: site.id,
      identifier,
      password,
      firstName,
      lastName,
      updatedAt: new Date().toISOString(),
    });

    await prisma.auditLog.create({
      data: {
        userId: admin.id,
        action: "VIP_SITE_AND_ACCOUNT_CREATED",
        entity: "VipSite",
        entityId: site.id,
        details: {
          name: site.name,
          slug: site.slug,
          identifier,
          firstName,
          lastName,
        },
      },
    });

    const urlPath = `/v/${site.slug}`;
    const absoluteUrl = `https://les-archives.vercel.app${urlPath}`;

    return NextResponse.json({
      success: true,
      site: {
        id: site.id,
        name: site.name,
        slug: site.slug,
        isActive: site.isActive,
        urlPath,
        absoluteUrl,
      },
      account: {
        id: user.id,
        identifier,
        password,
        firstName,
        lastName,
      },
      /** Texte prêt à envoyer au client */
      handoff: [
        `Espace VIP : ${site.name}`,
        `Lien : ${absoluteUrl}`,
        `Identifiant : ${identifier}`,
        `Mot de passe : ${password}`,
        ``,
        `Connectez-vous avec ces identifiants. Tout le catalogue est inclus, sans paiement.`,
      ].join("\n"),
      message: "Site + compte créés. Identifiants conservés dans le panel admin.",
    });
  } catch (e) {
    if (e instanceof z.ZodError) {
      return NextResponse.json({ error: "Données invalides (prénom et nom requis)" }, { status: 400 });
    }
    console.error("[VIP create]", e);
    return NextResponse.json({ error: "Erreur création VIP" }, { status: 500 });
  }
}
