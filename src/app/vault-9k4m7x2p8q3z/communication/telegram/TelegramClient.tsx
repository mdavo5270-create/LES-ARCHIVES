"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface Props {
  initialConfig: {
    hasToken: boolean;
    maskedToken: string;
    botUsername: string;
    enabled: boolean;
    autoNotifyRecharge: boolean;
    autoNotifyPurchase: boolean;
    autoNotifySupport: boolean;
  };
  users: {
    id: string;
    identifier: string;
    firstName: string;
    lastName: string;
    phone: string;
    telegramChatId: string | null;
    telegramEnabled: boolean;
  }[];
  logs: {
    id: string;
    chatId: string;
    message: string;
    status: string;
    error: string | null;
    createdAt: string;
  }[];
}

type Check = { name: string; ok: boolean; detail: string };

export function TelegramClient({ initialConfig, users, logs }: Props) {
  const router = useRouter();
  const [diag, setDiag] = useState<Check[] | null>(null);
  const [diagLoading, setDiagLoading] = useState(false);

  async function runDiagnostic() {
    setDiagLoading(true);
    try {
      const res = await fetch("/api/admin/telegram/diagnostic");
      const d = await res.json();
      setDiag(res.ok ? d.checks : [{ name: "Diagnostic", ok: false, detail: d.error || "Erreur" }]);
    } finally {
      setDiagLoading(false);
    }
  }

  async function repair(action: "SET_WEBHOOK" | "USE_POLLING") {
    const label =
      action === "SET_WEBHOOK"
        ? "Enregistrer le webhook sécurisé auprès de Telegram ?"
        : "Supprimer le webhook et revenir au mode polling (serveur permanent requis) ?";
    if (!confirm(label)) return;
    setDiagLoading(true);
    try {
      const res = await fetch("/api/admin/telegram/diagnostic", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) alert(d.error || "Échec");
    } finally {
      setDiagLoading(false);
    }
    await runDiagnostic();
  }
  const [botToken, setBotToken] = useState(
    initialConfig.hasToken ? initialConfig.maskedToken : ""
  );
  const [botUsername, setBotUsername] = useState(initialConfig.botUsername);
  const [enabled, setEnabled] = useState(initialConfig.enabled);
  const [autoNotifyRecharge, setAutoNotifyRecharge] = useState(
    initialConfig.autoNotifyRecharge
  );
  const [autoNotifyPurchase, setAutoNotifyPurchase] = useState(
    initialConfig.autoNotifyPurchase
  );
  const [autoNotifySupport, setAutoNotifySupport] = useState(
    initialConfig.autoNotifySupport
  );

  const [targetUserId, setTargetUserId] = useState(users[0]?.id || "");
  const [directMessage, setDirectMessage] = useState("");
  const [chatEdits, setChatEdits] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    users.forEach((u) => {
      map[u.id] = u.telegramChatId || "";
    });
    return map;
  });

  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function saveConfig(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMsg("");
    setErr("");
    try {
      const res = await fetch("/api/admin/telegram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SAVE_CONFIG",
          botToken,
          botUsername,
          enabled,
          autoNotifyRecharge,
          autoNotifyPurchase,
          autoNotifySupport,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Erreur");
      setMsg("Configuration Telegram enregistrée côté serveur.");
      router.refresh();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  async function sendDirect(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMsg("");
    setErr("");
    try {
      const res = await fetch("/api/admin/telegram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SEND_USER_MESSAGE",
          userId: targetUserId,
          message: directMessage,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Erreur");
      setDirectMessage("");
      setMsg("Message Telegram envoyé.");
      router.refresh();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  async function saveUserTelegram(userId: string, nextEnabled: boolean) {
    setLoading(true);
    setErr("");
    try {
      const res = await fetch("/api/admin/telegram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "TOGGLE_USER_TELEGRAM",
          userId,
          telegramEnabled: nextEnabled,
          telegramChatId: chatEdits[userId] || "",
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Erreur");
      router.refresh();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Erreur");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-8">
      {err && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm p-3 rounded-lg">
          {err}
        </div>
      )}
      {msg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm p-3 rounded-lg">
          {msg}
        </div>
      )}

      {/* Diagnostic du bot */}
      <section className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center gap-2 justify-between">
          <h2 className="font-semibold">Diagnostic du bot</h2>
          <div className="flex flex-wrap gap-2">
            <button onClick={runDiagnostic} disabled={diagLoading} className="px-3 py-1.5 rounded-lg bg-gray-900 text-white text-sm disabled:opacity-50">
              {diagLoading ? "Vérification…" : "Lancer le diagnostic"}
            </button>
            <button onClick={() => repair("SET_WEBHOOK")} disabled={diagLoading} className="px-3 py-1.5 rounded-lg border text-sm disabled:opacity-50">
              Réparer : activer le webhook
            </button>
            <button onClick={() => repair("USE_POLLING")} disabled={diagLoading} className="px-3 py-1.5 rounded-lg border text-sm disabled:opacity-50">
              Passer en mode polling
            </button>
          </div>
        </div>
        {diag && (
          <ul className="text-sm divide-y">
            {diag.map((c) => (
              <li key={c.name} className="py-2 flex gap-2">
                <span>{c.ok ? "✅" : "❌"}</span>
                <span>
                  <b>{c.name}</b>
                  <br />
                  <span className="text-gray-600 break-words">{c.detail}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Config Bot */}
      <form
        onSubmit={saveConfig}
        className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 shadow-sm"
      >
        <h2 className="font-semibold text-base text-slate-900">
          Configuration du Bot Telegram (token stocké côté serveur uniquement)
        </h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="label text-xs">Token du Bot (BotFather)</label>
            <input
              type="password"
              className="input font-mono text-sm"
              placeholder="123456:ABC-DEF..."
              value={botToken}
              onChange={(e) => setBotToken(e.target.value)}
            />
          </div>
          <div>
            <label className="label text-xs">Nom d&apos;utilisateur du bot</label>
            <input
              className="input text-sm"
              placeholder="@LesArchivesBot"
              value={botUsername}
              onChange={(e) => setBotUsername(e.target.value)}
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-5 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
            />
            <span>Activer le bot Telegram</span>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={autoNotifyRecharge}
              onChange={(e) => setAutoNotifyRecharge(e.target.checked)}
            />
            <span>Notifier automatiquement les recharges</span>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={autoNotifyPurchase}
              onChange={(e) => setAutoNotifyPurchase(e.target.checked)}
            />
            <span>Notifier automatiquement les achats</span>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={autoNotifySupport}
              onChange={(e) => setAutoNotifySupport(e.target.checked)}
            />
            <span>Notifier automatiquement le support</span>
          </label>
        </div>
        <button
          type="submit"
          disabled={loading}
          className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium"
        >
          Enregistrer la configuration
        </button>
      </form>

      {/* Envoi message ciblé */}
      <form
        onSubmit={sendDirect}
        className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 shadow-sm"
      >
        <h2 className="font-semibold text-base text-slate-900">
          Envoyer un message Telegram à un utilisateur
        </h2>
        <div className="grid sm:grid-cols-3 gap-3">
          <div>
            <label className="label text-xs">Utilisateur</label>
            <select
              className="input text-sm"
              value={targetUserId}
              onChange={(e) => setTargetUserId(e.target.value)}
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.identifier} — {u.firstName} {u.lastName}{" "}
                  {u.telegramChatId ? `(Chat: ${u.telegramChatId})` : "(Non lié)"}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="label text-xs">Message</label>
            <input
              required
              className="input text-sm"
              placeholder="Votre message..."
              value={directMessage}
              onChange={(e) => setDirectMessage(e.target.value)}
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={loading || !targetUserId}
          className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold"
        >
          Envoyer sur Telegram
        </button>
      </form>

      {/* Comptes associés */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-sm">
        <div className="p-4 border-b border-slate-100">
          <h2 className="font-semibold text-sm text-slate-900">
            Association des comptes Telegram &amp; préférences
          </h2>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left border-b bg-slate-50 text-slate-600">
              <th className="p-3">ID</th>
              <th className="p-3">Utilisateur</th>
              <th className="p-3">Chat ID Telegram</th>
              <th className="p-3">Notifications</th>
              <th className="p-3">Action</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b border-slate-100">
                <td className="p-3 font-mono text-xs">{u.identifier}</td>
                <td className="p-3">
                  {u.firstName} {u.lastName}
                </td>
                <td className="p-3">
                  <input
                    className="px-2.5 py-1 border border-slate-300 rounded text-xs font-mono w-40"
                    placeholder="Chat ID"
                    value={chatEdits[u.id] ?? ""}
                    onChange={(e) =>
                      setChatEdits((prev) => ({ ...prev, [u.id]: e.target.value }))
                    }
                  />
                </td>
                <td className="p-3">
                  <span
                    className={`text-xs px-2 py-0.5 rounded ${
                      u.telegramEnabled
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-red-100 text-red-700"
                    }`}
                  >
                    {u.telegramEnabled ? "Activées" : "Désactivées"}
                  </span>
                </td>
                <td className="p-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => saveUserTelegram(u.id, u.telegramEnabled)}
                    className="px-2.5 py-1 rounded border border-slate-300 text-xs"
                  >
                    Sauver ID
                  </button>
                  <button
                    type="button"
                    onClick={() => saveUserTelegram(u.id, !u.telegramEnabled)}
                    className="px-2.5 py-1 rounded border border-slate-300 text-xs"
                  >
                    {u.telegramEnabled ? "Désactiver" : "Activer"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Historique */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-sm">
        <div className="p-4 border-b border-slate-100">
          <h2 className="font-semibold text-sm text-slate-900">
            Historique des notifications Telegram
          </h2>
        </div>
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left border-b bg-slate-50 text-slate-600">
              <th className="p-3">Date</th>
              <th className="p-3">Chat ID</th>
              <th className="p-3">Statut</th>
              <th className="p-3">Message</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id} className="border-b border-slate-100">
                <td className="p-3 whitespace-nowrap">
                  {new Date(l.createdAt).toLocaleString("fr-FR")}
                </td>
                <td className="p-3 font-mono">{l.chatId}</td>
                <td className="p-3">
                  <span
                    className={`px-2 py-0.5 rounded ${
                      l.status === "SENT"
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {l.status}
                  </span>
                  {l.error && <span className="text-red-600 ml-2">{l.error}</span>}
                </td>
                <td className="p-3 max-w-md truncate">{l.message}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {logs.length === 0 && (
          <p className="p-5 text-center text-slate-400 text-xs">Aucun envoi enregistré.</p>
        )}
      </div>
    </div>
  );
}
