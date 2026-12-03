"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Send } from "lucide-react";

interface Props {
  botUsername: string;
  initialChatId: string | null;
  initialEnabled: boolean;
}

export function TelegramLinkCard({
  botUsername,
  initialChatId,
  initialEnabled,
}: Props) {
  const router = useRouter();
  const [chatId, setChatId] = useState(initialChatId);
  const [enabled, setEnabled] = useState(initialEnabled);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const cleanUsername = botUsername.replace(/^@/, "") || "LesArchivesNoonBot";

  async function openSecureLink() {
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/user/telegram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "CREATE_LINK_TOKEN" }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Erreur");
      window.open(d.url, "_blank", "noopener,noreferrer");
      setMessage(
        "Appuyez sur Démarrer dans Telegram pour finaliser l'association sécurisée (valable 15 minutes), puis actualisez la page."
      );
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  async function toggle() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/user/telegram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "TOGGLE", telegramEnabled: !enabled }),
      });
      const d = await res.json();
      if (res.ok) setEnabled(d.telegramEnabled);
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  async function unlink() {
    setLoading(true);
    try {
      const res = await fetch("/api/user/telegram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "UNLINK" }),
      });
      if (res.ok) {
        setChatId(null);
        setMessage("Compte Telegram dissocié.");
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card p-5 mb-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Send className="w-4 h-4 text-sky-600" />
            <h2 className="font-semibold text-base">
              Notifications &amp; Bot Telegram (@{cleanUsername})
            </h2>
          </div>
          {chatId ? (
            <p className="text-xs text-archive-600 mt-1">
              Associé (Chat ID : <span className="font-mono">{chatId}</span>) ·{" "}
              <span className={enabled ? "text-green-700 font-medium" : "text-amber-700"}>
                {enabled ? "Notifications actives" : "Notifications en pause"}
              </span>
            </p>
          ) : (
            <p className="text-xs text-archive-600 mt-1">
              Associez votre compte en un clic via un lien sécurisé ou connectez-vous directement
              dans @{cleanUsername} avec votre ID et mot de passe.
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {chatId ? (
            <>
              <button
                type="button"
                onClick={toggle}
                disabled={loading}
                className="btn-secondary text-xs py-1.5 px-3"
              >
                {enabled ? "Mettre en pause" : "Réactiver"}
              </button>
              <button
                type="button"
                onClick={unlink}
                disabled={loading}
                className="text-xs px-3 py-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50"
              >
                Dissocier
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={openSecureLink}
              disabled={loading}
              className="btn-primary text-xs py-1.5 px-4"
            >
              {loading ? "Génération..." : `Associer @${cleanUsername}`}
            </button>
          )}
        </div>
      </div>

      {error && <p className="text-xs text-red-600 mt-3">{error}</p>}
      {message && <p className="text-xs text-green-700 mt-3">{message}</p>}
    </div>
  );
}
