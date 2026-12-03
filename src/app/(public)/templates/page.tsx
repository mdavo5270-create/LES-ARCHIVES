import { getCachedCategories, getCachedTemplates } from "@/lib/catalog-cache";
import { TemplatesCatalog } from "./TemplatesCatalog";

export const revalidate = 60;

export default async function TemplatesPage() {
  const [templates, categories] = await Promise.all([
    getCachedTemplates(),
    getCachedCategories(),
  ]);

  return (
    <TemplatesCatalog
      templates={templates}
      categories={categories.map(({ id, name, slug }) => ({ id, name, slug }))}
    />
  );
}
