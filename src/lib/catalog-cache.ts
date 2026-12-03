import { unstable_cache } from "next/cache";
import { prisma } from "./prisma";

export const getCachedHomeData = unstable_cache(
  async () => {
    const [featuredTemplates, categories] = await Promise.all([
      prisma.template
        .findMany({
          where: { isPublished: true, isVisible: true },
          include: { category: { select: { name: true } } },
          orderBy: [{ order: "asc" }, { createdAt: "desc" }],
          take: 6,
        })
        .catch(() => []),
      prisma.category
        .findMany({
          where: { isActive: true },
          orderBy: { order: "asc" },
          take: 6,
        })
        .catch(() => []),
    ]);
    return { featuredTemplates, categories };
  },
  ["home-catalog-v1"],
  { revalidate: 30, tags: ["catalog"] }
);

export const getCachedCategories = unstable_cache(
  async () => {
    return prisma.category.findMany({
      where: { isActive: true },
      orderBy: { order: "asc" },
      include: {
        _count: { select: { templates: { where: { isPublished: true, isVisible: true } } } },
      },
    });
  },
  ["categories-list-v1"],
  { revalidate: 60, tags: ["catalog"] }
);

export const getCachedPackages = unstable_cache(
  async () => {
    return prisma.creditPackage.findMany({
      where: { isActive: true },
      orderBy: { order: "asc" },
    });
  },
  ["credit-packages-v1"],
  { revalidate: 60, tags: ["catalog"] }
);

export const getCachedTemplates = unstable_cache(
  async () =>
    prisma.template.findMany({
      where: { isPublished: true, isVisible: true },
      select: {
        id: true,
        slug: true,
        name: true,
        description: true,
        keywords: true,
        imageUrl: true,
        temporaryPrice: true,
        temporaryMaxGenerations: true,
        pack2Price: true,
        pack2MaxGenerations: true,
        permanentPrice: true,
        category: { select: { id: true, name: true, slug: true } },
      },
      orderBy: [{ order: "asc" }, { name: "asc" }],
    }),
  ["templates-list-v1"],
  { revalidate: 60, tags: ["catalog"] }
);
