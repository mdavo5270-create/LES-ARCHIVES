"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { FavoriteButton } from "@/components/FavoriteButton";
import type { getCachedTemplates } from "@/lib/catalog-cache";

type CatalogTemplate = Awaited<ReturnType<typeof getCachedTemplates>>[number];
type Category = { id: string; name: string; slug: string };

export function TemplatesCatalog({
  templates,
  categories,
}: {
  templates: CatalogTemplate[];
  categories: Category[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setQuery(params.get("q")?.trim() || "");
    setSelectedCategory(params.get("category") || "");

    const syncFilters = () => {
      const current = new URLSearchParams(window.location.search);
      setQuery(current.get("q")?.trim() || "");
      setSelectedCategory(current.get("category") || "");
    };
    window.addEventListener("popstate", syncFilters);

    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return null;
        return fetch("/api/favorites", { cache: "no-store" }).then((favRes) =>
          favRes.ok ? favRes.json() : null
        );
      })
      .then((data) => {
        if (!active || !data?.favorites) return;
        setIsLoggedIn(true);
        setFavoriteIds(
          new Set(data.favorites.map((item: { template: { id: string } }) => item.template.id))
        );
      })
      .catch(() => undefined);
    return () => {
      active = false;
      window.removeEventListener("popstate", syncFilters);
    };
  }, []);

  const visibleTemplates = useMemo(() => {
    const normalized = query.toLocaleLowerCase("fr");
    return templates.filter((template) => {
      if (selectedCategory && template.category.slug !== selectedCategory) return false;
      if (!normalized) return true;
      const searchable = [template.name, template.description, template.keywords, template.category.name]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase("fr");
      return searchable.includes(normalized);
    });
  }, [templates, query, selectedCategory]);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (selectedCategory) params.set("category", selectedCategory);
    if (query.trim()) params.set("q", query.trim());
    const search = params.toString();
    router.push(search ? `/templates?${search}` : "/templates");
  }

  function chooseCategory(slug: string) {
    setSelectedCategory(slug);
    const params = new URLSearchParams();
    if (slug) params.set("category", slug);
    if (query.trim()) params.set("q", query.trim());
    const search = params.toString();
    router.push(search ? `/templates?${search}` : "/templates");
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-10">
      <h1 className="text-3xl font-serif mb-2">Catalogue des documents</h1>
      <p className="text-archive-600 mb-6">
        Choisissez un document, achetez un accès temporaire (24h) ou définitif, puis
        personnalisez et générez vos PDF.
      </p>

      <form onSubmit={submitSearch} className="mb-6 flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-archive-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Rechercher un document (ex: quittance, location, attestation, facture...)"
            className="input pl-10"
          />
        </div>
        <button type="submit" className="btn-primary px-6">Rechercher</button>
        {(query || selectedCategory) && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setSelectedCategory("");
              router.push("/templates");
            }}
            className="btn-secondary text-center"
          >
            Réinitialiser
          </button>
        )}
      </form>

      <div className="flex flex-wrap gap-2 mb-8">
        <button
          type="button"
          onClick={() => chooseCategory("")}
          className={`px-3 py-1.5 rounded-full text-sm ${
            !selectedCategory ? "bg-archive-800 text-white" : "bg-archive-100 text-archive-700 hover:bg-archive-200"
          }`}
        >
          Tous
        </button>
        {categories.map((category) => (
          <button
            type="button"
            key={category.id}
            onClick={() => chooseCategory(category.slug)}
            className={`px-3 py-1.5 rounded-full text-sm ${
              selectedCategory === category.slug
                ? "bg-archive-800 text-white"
                : "bg-archive-100 text-archive-700 hover:bg-archive-200"
            }`}
          >
            {category.name}
          </button>
        ))}
      </div>

      {visibleTemplates.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="text-archive-500">Aucun document trouvé pour cette recherche.</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {visibleTemplates.map((template) => (
            <div key={template.id} className="card overflow-hidden hover:shadow-md transition group flex flex-col">
              <Link href={`/templates/${template.slug}`} className="block flex-1">
                <div className="h-40 bg-archive-100 flex items-center justify-center text-archive-400 relative">
                  {template.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={template.imageUrl} alt={template.name} className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-4xl">📄</span>
                  )}
                </div>
                <div className="p-4">
                  <p className="text-xs text-archive-500 mb-1">{template.category.name}</p>
                  <h3 className="font-semibold group-hover:text-archive-700">{template.name}</h3>
                  {template.description && (
                    <p className="text-xs text-archive-500 mt-1 line-clamp-2">{template.description}</p>
                  )}
                </div>
              </Link>
              <div className="px-4 pb-4 pt-2 border-t border-archive-100 flex items-center justify-between gap-2">
                <div className="flex flex-wrap gap-3 text-xs">
                  <span className="text-archive-600">
                    {template.temporaryMaxGenerations ? `${template.temporaryMaxGenerations} gén. : ` : "24h : "}
                    <strong>{template.temporaryPrice}</strong> cr.
                  </span>
                  {template.pack2Price && template.pack2MaxGenerations && (
                    <span className="text-archive-600">
                      {template.pack2MaxGenerations} gén. : <strong>{template.pack2Price}</strong> cr.
                    </span>
                  )}
                  <span className="text-archive-900">Déf. : <strong>{template.permanentPrice}</strong> cr.</span>
                </div>
                {isLoggedIn && (
                  <FavoriteButton
                    templateId={template.id}
                    initialFavorite={favoriteIds.has(template.id)}
                    compact
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
