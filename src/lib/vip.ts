import { prisma } from "@/lib/prisma";

export function slugifyVip(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export async function getActiveVipSiteBySlug(slug: string) {
  const clean = slugifyVip(slug);
  if (!clean) return null;
  return prisma.vipSite.findFirst({
    where: { slug: clean, isActive: true },
  });
}

export async function userHasVipAccess(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      isBlocked: true,
      vipSiteId: true,
      vipSite: { select: { isActive: true } },
    },
  });
  if (!user || user.isBlocked || !user.vipSiteId) return false;
  return Boolean(user.vipSite?.isActive);
}

/** Vignette d'aperçu pour la grille VIP (évite les images cassées). */
export function vipTemplateThumb(template: {
  imageUrl?: string | null;
  slug?: string;
  layout?: unknown;
}): string | null {
  const layout = template.layout as { renderer?: string } | null;
  const renderer = layout?.renderer || "";
  const slug = (template.slug || "").toLowerCase();
  // Priorité aux aperçus SVG locaux (fiables) pour tickets connus
  if (renderer === "wu-receipt" || slug.includes("western") || slug.includes("wu")) {
    return "/templates/wu-recu.svg";
  }
  if (renderer === "bcp-ticket" || slug.includes("bcp")) {
    return "/templates/bcp-recu.svg";
  }
  if (renderer === "acte-donation" || slug.includes("donation") || slug.includes("acte-de-donation")) {
    return "/templates/acte-donation.svg";
  }
  const url = (template.imageUrl || "").trim();
  if (url && !url.includes("undefined") && !url.includes("null")) {
    return url;
  }
  return null;
}
