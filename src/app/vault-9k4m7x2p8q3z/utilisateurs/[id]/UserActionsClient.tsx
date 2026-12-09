"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface Props {
  userId: string;
  initialProfile: {
    firstName: string;
    lastName: string;
    phone: string;
  };
  isBlocked: boolean;
  isClosed: boolean;
  isSelf: boolean;
}

export function UserActionsClient({
  userId,
  initialProfile,
  isBlocked,
  isClosed,
  isSelf,
}: Props) {
  const router = useRouter();
  const [firstName, setFirstName] = useState(initialProfile.firstName);
  const [lastName, setLastName] = useState(initialProfile.lastName);
  const [phone, setPhone] = useState(initialProfile.phone);

  const [adjustMode, setAdjustMode] = useState<"CREDIT" | "DEBIT">("CREDIT");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [infoMsg, setInfoMsg] = useState("");
  const [resetResult, setResetResult] = useState<{
    identifier: string;
    newPassword: string;
  } | null>(null);

  async function handleUpdateProfile(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setInfoMsg("");
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPDATE_PROFILE",
          firstName,
          lastName,
          phone,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur");
      setInfoMsg("Informations utilisateur mises à jour.");
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  async function handleAdjust(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setInfoMsg("");
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ADJUST_CREDITS",
          adjustMode,
          amount: Number(amount),
          reason,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur");
      setAmount("");
      setReason("");
      setInfoMsg("Portefeuille mis à jour et enregistré dans le journal d'audit.");
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  async function toggleBlock() {
    if (
      !confirm(
        isBlocked
          ? "Débloquer ce compte utilisateur ?"
          : "Bloquer ce compte utilisateur ?"
      )
    )
      return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "TOGGLE_BLOCK", isBlocked: !isBlocked }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur");
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  async function closeForever() {
    const typed = prompt(
      "Suppression définitive. Ce numéro ne pourra plus se connecter NI créer un nouveau compte.\nTapez SUPPRIMER pour confirmer."
    );
    if (typed !== "SUPPRIMER") return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "CLOSE_FOREVER" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur");
      setInfoMsg("Compte supprimé définitivement. Le numéro est interdit à vie.");
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  async function resetPassword() {
    if (
      !confirm(
        "Générer un nouveau mot de passe pour cet utilisateur ? L'ancien ne fonctionnera plus."
      )
    )
      return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "RESET_PASSWORD" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur");
      setResetResult({
        identifier: data.identifier,
        newPassword: data.newPassword,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm p-3 rounded-lg">
          {error}
        </div>
      )}
      {infoMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm p-3 rounded-lg">
          {infoMsg}
        </div>
      )}

      {resetResult && (
        <div className="bg-amber-50 border border-amber-300 rounded-lg p-4 text-sm">
          <p className="font-semibold text-amber-900 mb-1">
            Nouveau mot de passe généré (à transmettre par canal sécurisé) :
          </p>
          <p className="font-mono">Identifiant : {resetResult.identifier}</p>
          <p className="font-mono">Mot de passe : {resetResult.newPassword}</p>
        </div>
      )}

      {/* Modifier informations */}
      <form
        onSubmit={handleUpdateProfile}
        className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 shadow-sm"
      >
        <h2 className="font-semibold text-base text-slate-900">
          Modifier les informations du compte
        </h2>
        <div className="grid sm:grid-cols-3 gap-3">
          <div>
            <label className="label text-xs">Nom</label>
            <input
              required
              className="input text-sm"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
            />
          </div>
          <div>
            <label className="label text-xs">Prénom</label>
            <input
              required
              className="input text-sm"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
            />
          </div>
          <div>
            <label className="label text-xs">Téléphone</label>
            <input
              required
              className="input text-sm"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={loading}
          className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
        >
          Enregistrer le profil
        </button>
      </form>

      {/* Ajustement portefeuille */}
      <form
        onSubmit={handleAdjust}
        className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 shadow-sm"
      >
        <h2 className="font-semibold text-base text-slate-900">
          Créditer / Débiter manuellement
        </h2>
        <div className="grid sm:grid-cols-3 gap-3">
          <div>
            <label className="label text-xs">Opération</label>
            <select
              className="input text-sm"
              value={adjustMode}
              onChange={(e) => setAdjustMode(e.target.value as "CREDIT" | "DEBIT")}
            >
              <option value="CREDIT">Créditer (+)</option>
              <option value="DEBIT">Débiter (-)</option>
            </select>
          </div>
          <div>
            <label className="label text-xs">Nombre de crédits</label>
            <input
              type="number"
              min={1}
              required
              className="input text-sm"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
          <div>
            <label className="label text-xs">Justification (obligatoire)</label>
            <input
              type="text"
              required
              className="input text-sm"
              placeholder="Motif enregistré dans l'audit..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={loading}
          className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-600"
        >
          Appliquer l&apos;opération
        </button>
      </form>

      {/* Sécurité compte */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4 shadow-sm">
        <div>
          <h2 className="font-semibold text-slate-900">Sécurité &amp; accès</h2>
          <p className="text-xs text-slate-500">
            Toutes les actions sont tracées dans le journal d&apos;activité.
          </p>
        </div>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={resetPassword}
            disabled={loading}
            className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium hover:bg-slate-50"
          >
            Réinitialiser le mot de passe
          </button>
          {!isSelf && !isClosed && (
            <button
              type="button"
              onClick={toggleBlock}
              disabled={loading}
              className={`px-4 py-2 rounded-lg text-xs font-medium ${
                isBlocked
                  ? "bg-emerald-600 text-white hover:bg-emerald-700"
                  : "bg-red-600 text-white hover:bg-red-700"
              }`}
            >
              {isBlocked ? "Débloquer le compte" : "Bloquer le compte"}
            </button>
          )}
          {!isSelf && !isClosed && (
            <button
              type="button"
              onClick={closeForever}
              disabled={loading}
              className="px-4 py-2 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-black"
            >
              Supprimer définitivement
            </button>
          )}
          {isClosed && (
            <p className="text-xs text-red-700 font-medium">
              Compte supprimé. Connexion et nouvelle inscription avec ce numéro sont impossibles.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
