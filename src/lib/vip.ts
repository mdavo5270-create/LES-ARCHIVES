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
