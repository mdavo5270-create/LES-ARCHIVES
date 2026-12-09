"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatDate } from "@/lib/utils";

interface AdminRow {
  id: string;
  identifier: string;
  firstName: string;
  lastName: string;
  phone: string;
  adminRole: string | null;
  twoFactorEnabled: boolean;
  isBlocked: boolean;
  lastLoginAt: string | null;
  categoryIds: string[];
}

interface CategoryOpt {
  id: string;
  name: string;
}

const ROLES = [
  { value: "SUPER_ADMIN", label: "Super administrateur (Accès total)" },
  { value: "ADMIN", label: "Administrateur (Gestion générale)" },
  { value: "FINANCE_MANAGER", label: "Gestionnaire financier (Paiements & crédits)" },
  { value: "CONTENT_MANAGER", label: "Gestionnaire de contenu (Templates & catégories)" },
  { value: "SUPPORT_AGENT", label: "Support client (Utilisateurs & assistance)" },
];

export function AdminsClient({
  admins,
  categories,
  isSuperAdmin,
  currentAdminId,
}: {
  admins: AdminRow[];
  categories: CategoryOpt[];
  isSuperAdmin: boolean;
  currentAdminId: string;
}) {
  const router = useRouter();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [adminRole, setAdminRole] = useState("ADMIN");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [createdCreds, setCreatedCreds] = useState<{
    identifier: string;
    password: string;
  } | null>(null);
  const [editingCatsFor, setEditingCatsFor] = useState<string | null>(null);
  const [draftCats, setDraftCats] = useState<string[]>([]);
  const [savingCats, setSavingCats] = useState(false);

  async function createAdmin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setCreatedCreds(null);
    try {
      const res = await fetch("/api/admin/admins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ firstName, lastName, phone, adminRole }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Erreur");
      setCreatedCreds({ identifier: d.admin.identifier, password: d.password });
      setFirstName("");
      setLastName("");
      setPhone("");
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  async function updateRole(id: string, nextRole: string) {
    const res = await fetch(`/api/admin/admins/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ adminRole: nextRole }),
    });
    const d = await res.json();
    if (!res.ok) alert(d.error || "Erreur");
    router.refresh();
  }

  async function toggleBlock(id: string, isBlocked: boolean) {
    const res = await fetch(`/api/admin/admins/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isBlocked: !isBlocked }),
    });
    const d = await res.json();
    if (!res.ok) alert(d.error || "Erreur");
    router.refresh();
  }

  async function resetPass(id: string) {
    if (!confirm("Réinitialiser le mot de passe de cet administrateur ?")) return;
    const res = await fetch(`/api/admin/admins/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resetPassword: true }),
    });
    const d = await res.json();
    if (!res.ok) {
      alert(d.error || "Erreur");
      return;
    }
    if (d.newPassword) {
      alert(`Nouveau mot de passe généré : ${d.newPassword}`);
    }
  }

  function openCatEditor(a: AdminRow) {
    setEditingCatsFor(a.id);
    setDraftCats([...a.categoryIds]);
  }

  function toggleDraftCat(catId: string) {
    setDraftCats((prev) =>
      prev.includes(catId) ? prev.filter((x) => x !== catId) : [...prev, catId]
    );
  }

  async function saveCategories(adminId: string) {
    setSavingCats(true);
    try {
      const res = await fetch(`/api/admin/admins/${adminId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ categoryIds: draftCats }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Erreur");
      setEditingCatsFor(null);
      router.refresh();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Erreur");
    } finally {
      setSavingCats(false);
    }
  }

  return (
    <div className="space-y-8">
      {isSuperAdmin ? (
        <form
          onSubmit={createAdmin}
          className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 shadow-sm"
        >
          <h2 className="font-semibold text-base text-slate-900">
            Créer un administrateur (réservé au Super Administrateur)
          </h2>
          {error && (
            <div className="bg-red-50 text-red-700 text-sm p-3 rounded-lg">{error}</div>
          )}
          {createdCreds && (
            <div className="bg-amber-50 border border-amber-300 rounded-lg p-4 text-sm space-y-1">
              <p className="font-semibold text-amber-900">
                Nouvel administrateur créé (notez ces clés d&apos;accès) :
              </p>
              <p className="font-mono">Identifiant : {createdCreds.identifier}</p>
              <p className="font-mono">Mot de passe : {createdCreds.password}</p>
            </div>
          )}

          <div className="grid sm:grid-cols-4 gap-3">
            <div>
              <label className="label text-xs">Nom *</label>
              <input
                required
                className="input text-sm"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
              />
            </div>
            <div>
              <label className="label text-xs">Prénom *</label>
              <input
                required
                className="input text-sm"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
              />
            </div>
            <div>
              <label className="label text-xs">Téléphone *</label>
              <input
                required
                type="tel"
                className="input text-sm"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            <div>
              <label className="label text-xs">Rôle *</label>
              <select
                className="input text-sm"
                value={adminRole}
                onChange={(e) => setAdminRole(e.target.value)}
              >
                {ROLES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium"
          >
            {loading ? "Création..." : "Créer l'administrateur"}
          </button>
        </form>
      ) : (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 text-sm p-4 rounded-xl">
          Seul le Super Administrateur peut créer ou modifier les comptes administrateurs.
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left border-b bg-slate-50 text-slate-600">
              <th className="p-3">ID</th>
              <th className="p-3">Nom</th>
              <th className="p-3">Téléphone</th>
              <th className="p-3">Rôle</th>
              <th className="p-3">Catégories</th>
              <th className="p-3">2FA</th>
              <th className="p-3">Dernière connexion</th>
              <th className="p-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {admins.map((a) => (
              <tr key={a.id} className="border-b border-slate-100 align-top">
                <td className="p-3 font-mono text-xs font-semibold">{a.identifier}</td>
                <td className="p-3 font-medium">
                  {a.firstName} {a.lastName}
                </td>
                <td className="p-3">{a.phone}</td>
                <td className="p-3">
                  {isSuperAdmin && a.id !== currentAdminId ? (
                    <select
                      className="px-2 py-1 border border-slate-300 rounded text-xs"
                      value={a.adminRole || "ADMIN"}
                      onChange={(e) => updateRole(a.id, e.target.value)}
                    >
                      {ROLES.map((r) => (
                        <option key={r.value} value={r.value}>
                          {r.value}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="font-mono text-xs">{a.adminRole || "ADMIN"}</span>
                  )}
                </td>
                <td className="p-3 max-w-[220px]">
                  {a.adminRole === "CONTENT_MANAGER" ? (
                    <div className="space-y-1">
                      <p className="text-[11px] text-slate-600">
                        {a.categoryIds.length === 0
                          ? "Aucune (voit rien)"
                          : `${a.categoryIds.length} catégorie(s)`}
                      </p>
                      {isSuperAdmin && (
                        <button
                          type="button"
                          onClick={() => openCatEditor(a)}
                          className="text-[11px] text-amber-700 underline"
                        >
                          Assigner
                        </button>
                      )}
                    </div>
                  ) : (
                    <span className="text-[11px] text-slate-400">—</span>
                  )}
                </td>
                <td className="p-3">
                  <span
                    className={`text-xs px-2 py-0.5 rounded ${
                      a.twoFactorEnabled
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {a.twoFactorEnabled ? "Active" : "Inactive"}
                  </span>
                </td>
                <td className="p-3 text-xs text-slate-500">
                  {a.lastLoginAt ? formatDate(a.lastLoginAt) : "Jamais"}
                </td>
                <td className="p-3 flex flex-wrap gap-2">
                  {isSuperAdmin && a.id !== currentAdminId && (
                    <>
                      <button
                        type="button"
                        onClick={() => resetPass(a.id)}
                        className="px-2 py-1 rounded border border-slate-300 text-xs"
                      >
                        Reset MDP
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleBlock(a.id, a.isBlocked)}
                        className={`px-2 py-1 rounded text-xs ${
                          a.isBlocked
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {a.isBlocked ? "Activer" : "Bloquer"}
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editingCatsFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-5 space-y-4">
            <h3 className="font-semibold text-slate-900">
              Catégories autorisées (CONTENT_MANAGER)
            </h3>
            <p className="text-xs text-slate-500">
              Coche les catégories que cet admin peut voir et modifier. Aucune case =
              accès vide (ne voit rien).
            </p>
            <div className="max-h-64 overflow-y-auto space-y-2 border border-slate-200 rounded-lg p-3">
              {categories.length === 0 && (
                <p className="text-xs text-slate-400">Aucune catégorie en base.</p>
              )}
              {categories.map((c) => (
                <label
                  key={c.id}
                  className="flex items-center gap-2 text-sm cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={draftCats.includes(c.id)}
                    onChange={() => toggleDraftCat(c.id)}
                  />
                  <span>{c.name}</span>
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingCatsFor(null)}
                className="px-3 py-1.5 rounded border border-slate-300 text-xs"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={savingCats}
                onClick={() => saveCategories(editingCatsFor)}
                className="px-3 py-1.5 rounded bg-slate-900 text-white text-xs"
              >
                {savingCats ? "Enregistrement..." : "Enregistrer"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
