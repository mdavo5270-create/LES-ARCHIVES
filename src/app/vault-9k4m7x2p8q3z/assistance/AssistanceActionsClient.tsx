"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface Props {
  requestId: string;
  currentStatus: string;
  currentNote: string | null;
  hasMatchedUser: boolean;
}

export function AssistanceActionsClient({
  requestId,
  currentStatus,
  currentNote,
  hasMatchedUser,
}: Props) {
  const router = useRouter();
  const [status, setStatus] = useState(currentStatus);
  const [adminNote, setAdminNote] = useState(currentNote || "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [credentials, setCredentials] = useState<{
    identifier: string;
    newPassword: string;
    phone: string;
  } | null>(null);

  async function saveUpdate(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/assistance/${requestId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, adminNote }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Erreur");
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
        "Réinitialiser le mot de passe de cet utilisateur et marquer la demande comme résolue ?"
      )
    )
      return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/assistance/${requestId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resetUserPassword: true,
          adminNote: adminNote || "Mot de passe réinitialisé par le service client.",
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Erreur");
      if (d.credentials) setCredentials(d.credentials);
      setStatus("RESOLVED");
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mt-4 pt-4 border-t border-slate-100 space-y-3">
      {error && (
        <div className="bg-red-50 text-red-700 text-xs p-2 rounded">{error}</div>
      )}

      {credentials && (
        <div className="bg-amber-50 border border-amber-300 rounded-lg p-3 text-xs space-y-1">
          <p className="font-semibold text-amber-900">
            Nouveaux accès générés (transmettre via un canal sécurisé) :
          </p>
          <p className="font-mono">Identifiant : {credentials.identifier}</p>
          <p className="font-mono">Nouveau mot de passe : {credentials.newPassword}</p>
          <p className="text-amber-800">Téléphone : {credentials.phone}</p>
        </div>
      )}

      <form onSubmit={saveUpdate} className="grid sm:grid-cols-12 gap-2 items-end">
        <div className="sm:col-span-3">
          <label className="label text-xs">Statut</label>
          <select
            className="input text-xs py-1.5"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="OPEN">Nouveau</option>
            <option value="IN_PROGRESS">En cours</option>
            <option value="WAITING">En attente</option>
            <option value="RESOLVED">Résolu</option>
            <option value="CLOSED">Fermé</option>
          </select>
        </div>
        <div className="sm:col-span-6">
          <label className="label text-xs">Note interne / réponse</label>
          <input
            className="input text-xs py-1.5"
            value={adminNote}
            onChange={(e) => setAdminNote(e.target.value)}
            placeholder="Vérification effectuée..."
          />
        </div>
        <div className="sm:col-span-3 flex gap-2">
          <button
            type="submit"
            disabled={loading}
            className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium hover:bg-slate-50 flex-1"
          >
            Enregistrer
          </button>
        </div>
      </form>

      {hasMatchedUser && (
        <div>
          <button
            type="button"
            onClick={resetPassword}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
          >
            Réinitialiser le mot de passe du compte associé
          </button>
        </div>
      )}
    </div>
  );
}
