import { redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { CategoriesClient } from "./CategoriesClient";

export default async function AdminCategoriesPage() {
  const admin = await requireAdminPermission("categories.manage");
  if (!admin) redirect("/vault-9k4m7x2p8q3z");

  const categories = await prisma.category.findMany({
    include: { _count: { select: { templates: true } } },
    orderBy: [{ order: "asc" }, { name: "asc" }],
  });

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <h1 className="text-2xl font-serif mb-6">Catégories de documents</h1>
      <CategoriesClient initialCategories={categories} />
    </div>
  );
}
