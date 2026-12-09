"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface CategoryRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  icon: string | null;
  order: number;
  isActive: boolean;
  _count: { templates: number };
}

export function CategoriesClient({
  initialCategories,
  restrictCreate = false,
}: {
  initialCategories: CategoryRow[];
  /** CONTENT_MANAGER scopé : pas de création / suppression globale */
  restrictCreate?: boolean;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [icon, setIcon] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [order, setOrder] = useState("0");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (restrictCreate) {
      setError("Création de catégorie réservée au Super Admin.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description: description || undefined,
          icon: icon || undefined,
          imageUrl: imageUrl || undefined,
          order: Number(order) || 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur");
      setName("");
      setDescription("");
      setIcon("");
      setImageUrl("");
      setOrder("0");
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  async function toggleActive(cat: CategoryRow) {
    await fetch(`/api/admin/categories/${cat.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !cat.isActive }),
    });
    router.refresh();
  }

  async function handleDelete(cat: CategoryRow) {
    if (restrictCreate) {
      alert("Suppression réservée au Super Admin.");
      return;
    }
    if (!confirm(`Supprimer la catégorie « ${cat.name} » ?`)) return;
    const res = await fetch(`/api/admin/categories/${cat.id}`, {
      method: "DELETE",
    });
    const d = await res.json();
    if (!res.ok) alert(d.error || "Erreur");
    router.refresh();
  }

  return (
    <div className="space-y-8">
      {!restrictCreate && (
      <form
        onSubmit={handleCreate}
        className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 shadow-sm"
      >
        <h2 className="font-semibold text-slate-900">Ajouter une catégorie</h2>
        {error && (
          <div className="bg-red-50 text-red-700 text-sm p-3 rounded-lg">{error}</div>
        )}
        <div className="grid sm:grid-cols-3 gap-3">
          <div>
            <label className="label text-xs">Nom *</label>
            <input
              className="input text-sm"
              required
              placeholder="Ex: Immobilier"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <label className="label text-xs">Icône (emoji ou nom)</label>
            <input
              className="input text-sm"
              placeholder="Ex: 🏠"
              value={icon}
              onChange={(e) => setIcon(e.target.value)}
            />
          </div>
          <div>
            <label className="label text-xs">Ordre d&apos;affichage</label>
            <input
              type="number"
              className="input text-sm"
              value={order}
              onChange={(e) => setOrder(e.target.value)}
            />
          </div>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="label text-xs">Description</label>
            <input
              className="input text-sm"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div>
            <label className="label text-xs">Image URL (optionnel)</label>
            <input
              className="input text-sm"
              placeholder="https://..."
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={loading}
          className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
        >
          {loading ? "Création..." : "Créer la catégorie"}
        </button>
      </form>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left border-b bg-slate-50 text-slate-600">
              <th className="p-3">Catégorie</th>
              <th className="p-3">Slug</th>
              <th className="p-3">Templates</th>
              <th className="p-3">Ordre</th>
              <th className="p-3">Statut</th>
              <th className="p-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {initialCategories.map((c) => (
              <tr key={c.id} className="border-b border-slate-100">
                <td className="p-3">
                  <div className="font-medium flex items-center gap-2">
                    {c.icon && <span>{c.icon}</span>}
                    <span>{c.name}</span>
                  </div>
                  {c.description && (
                    <div className="text-xs text-slate-500">{c.description}</div>
                  )}
                </td>
                <td className="p-3 font-mono text-xs">{c.slug}</td>
                <td className="p-3">{c._count.templates}</td>
                <td className="p-3">{c.order}</td>
                <td className="p-3">
                  <span
                    className={`text-xs px-2 py-0.5 rounded font-medium ${
                      c.isActive
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {c.isActive ? "Active" : "Inactive"}
                  </span>
                </td>
                <td className="p-3 flex gap-2">
                  <button
                    onClick={() => toggleActive(c)}
                    className="px-2.5 py-1 rounded border border-slate-300 text-xs hover:bg-slate-50"
                  >
                    {c.isActive ? "Désactiver" : "Activer"}
                  </button>
                  {!restrictCreate && c._count.templates === 0 && (
                    <button
                      onClick={() => handleDelete(c)}
                      className="text-xs bg-red-50 text-red-700 px-2.5 py-1 rounded hover:bg-red-100"
                    >
                      Supprimer
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
