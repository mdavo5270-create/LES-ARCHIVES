import bcrypt from "bcryptjs";
import { prisma } from "./prisma";
import { escapeHtml } from "./html";
import { sendAdminTelegramMessage, getAdminBotUsername, purgeAdminChatHistory } from "./telegram-admin";
import { addAdminIp, listAdminIps, removeAdminIp } from "./admin-ips";
import { createNotification } from "./notifications";
import { handleAdminOps } from "./telegram-admin-ops";

type TgUpdate = {
  update_id?: number;
  message?: {
    message_id?: number;
    text?: string;
    chat?: { id?: number };
    from?: { id?: number; username?: string };
  };
  callback_query?: {
    id?: string;
    data?: string;
    message?: { chat?: { id?: number } };
    from?: { id?: number };
  };
};

const pendingLogin = new Map<string, { identifier: string; expires: number }>();

function helpText(): string {
  return [
    "<b>LES ARCHIVES — Bot Admin</b>",
    "",
    "/start — présentation",
    "/login <IDENTIFIANT> — lier ce chat",
    "/logout — détacher ce chat",
    "/menu — commandes",
    "/nettoyer [N] — effacer les N derniers messages (défaut 200, max 500)",
    "/stats — indicateurs du jour",
    "/recharges — recharges en attente",
    "/valider <id> — approuver une recharge",
    "/rejeter <id> [motif] — rejeter",
    "/assistance — tickets ouverts",
    "/ip list|add|remove — IP panel admin",
    "/whoami — compte lié",
    "/health /db /deploy — ops",
  ].join("\n");
}

async function requireLinkedAdmin(chatId: string) {
  return prisma.user.findFirst({
    where: { role: "ADMIN", isBlocked: false, telegramAdminChatId: chatId },
  });
}

async function reply(chatId: string, message: string) {
  await sendAdminTelegramMessage({ chatId, message });
}

export async function handleAdminTelegramUpdate(update: TgUpdate): Promise<void> {
  const msg = update.message;
  const chatIdNum = msg?.chat?.id ?? update.callback_query?.message?.chat?.id;
  if (chatIdNum == null) return;
  const chatId = String(chatIdNum);
  const rawText = (msg?.text || "").trim();
  const text = rawText.startsWith("/")
    ? (() => {
        const parts = rawText.split(/\s+/);
        const cmd0 = parts[0].split("@")[0].toLowerCase();
        return [cmd0, ...parts.slice(1)].join(" ");
      })()
    : rawText;

  const cmd = text.split(/\s+/)[0]?.toLowerCase() || "";

  if (cmd === "/nettoyer" || cmd === "/clean" || cmd === "/purge") {
    const fromId = msg?.message_id || 0;
    const partsArgs = text.split(/\s+/).slice(1);
    const numArg = partsArgs.find((p) => /^\d+$/.test(p));
    const howMany = Math.min(Number(numArg) || 200, 500);
    const n = await purgeAdminChatHistory(chatId, fromId, howMany);
    const rest = partsArgs.map((s) => s.toLowerCase());
    if (rest.includes("queue") || rest.includes("file")) {
      const admin = await requireLinkedAdmin(chatId);
      if (admin) {
        const res = await prisma.telegramUpdate.deleteMany({
          where: { status: { in: ["PENDING", "FAILED", "PROCESSED"] } },
        });
        await reply(
          chatId,
          "🧹 Historique traité (" + String(n) + "). File DB: " + String(res.count) + " lignes. Relance /nettoyer si besoin."
        );
        return;
      }
    }
    await reply(
      chatId,
      n > 0
        ? "🧹 Historique nettoyé (jusqu'à " + String(howMany) + " messages ciblés). Renvoie /nettoyer ou /nettoyer 500 pour continuer."
        : "🧹 Rien à supprimer depuis cet ID. Essaie /nettoyer 500."
    );
    return;
  }

  if (cmd === "/start" || cmd === "/help" || cmd === "/menu") {
    const admin = await requireLinkedAdmin(chatId);
    await reply(
      chatId,
      admin
        ? helpText() + "\n\nLié : <code>" + escapeHtml(admin.identifier) + "</code>"
        : helpText() + "\n\nNon lié. /login ARC…"
    );
    return;
  }

  if (cmd === "/login") {
    const identifier = text.split(/\s+/)[1]?.toUpperCase();
    if (!identifier) {
      await reply(chatId, "Usage : /login ARC0000001");
      return;
    }
    const admin = await prisma.user.findFirst({
      where: { identifier, role: "ADMIN", isBlocked: false },
    });
    if (!admin) {
      await reply(chatId, "Identifiant admin inconnu.");
      return;
    }
    pendingLogin.set(chatId, { identifier, expires: Date.now() + 5 * 60 * 1000 });
    await reply(chatId, "Envoie le mot de passe admin (expire en 5 min).");
    return;
  }

  const pending = pendingLogin.get(chatId);
  if (pending && text && !text.startsWith("/")) {
    if (Date.now() > pending.expires) {
      pendingLogin.delete(chatId);
      await reply(chatId, "Session login expirée. /login à nouveau.");
      return;
    }
    const admin = await prisma.user.findFirst({
      where: { identifier: pending.identifier, role: "ADMIN", isBlocked: false },
    });
    if (!admin || !admin.passwordHash) {
      pendingLogin.delete(chatId);
      await reply(chatId, "Compte invalide.");
      return;
    }
    const ok = await bcrypt.compare(text, admin.passwordHash);
    if (!ok) {
      await reply(chatId, "Mot de passe incorrect.");
      return;
    }
    pendingLogin.delete(chatId);
    await prisma.user.update({
      where: { id: admin.id },
      data: { telegramAdminChatId: chatId },
    });
    await reply(chatId, "✅ Lié : <code>" + escapeHtml(admin.identifier) + "</code>\n/menu");
    return;
  }

  if (cmd === "/logout") {
    const admin = await requireLinkedAdmin(chatId);
    if (admin) {
      await prisma.user.update({ where: { id: admin.id }, data: { telegramAdminChatId: null } });
      await reply(chatId, "Déconnecté.");
    } else {
      await reply(chatId, "Pas de session liée.");
    }
    return;
  }

  const admin = await requireLinkedAdmin(chatId);
  if (!admin) {
    await reply(chatId, "Non autorisé. /login ARC…");
    return;
  }

  if (cmd === "/whoami") {
    await reply(
      chatId,
      "<b>" + escapeHtml(admin.identifier) + "</b>\nRôle : " +
        escapeHtml(admin.adminRole || "ADMIN")
    );
    return;
  }

  if (cmd === "/stats") {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const [users, pendingR, docs] = await Promise.all([
      prisma.user.count({ where: { role: "USER" } }),
      prisma.recharge.count({ where: { status: "PENDING" } }),
      prisma.generatedDocument.count({ where: { createdAt: { gte: start } } }),
    ]);
    await reply(
      chatId,
      "<b>Stats</b>\nClients : " + users + "\nRecharges pending : " + pendingR + "\nPDF aujourd'hui : " + docs
    );
    return;
  }

  if (cmd === "/recharges") {
    const rows = await prisma.recharge.findMany({
      where: { status: "PENDING" },
      orderBy: { createdAt: "desc" },
      take: 15,
      include: { user: { select: { identifier: true, phone: true } } },
    });
    if (!rows.length) {
      await reply(chatId, "Aucune recharge en attente.");
      return;
    }
    const lines = rows.map(
      (r) =>
        "<code>" +
        r.id.slice(0, 10) +
        "</code> " +
        escapeHtml(r.user?.identifier || "?") +
        " · " +
        r.credits +
        " cr"
    );
    await reply(chatId, "<b>Recharges PENDING</b>\n" + lines.join("\n") + "\n\n/valider ID · /rejeter ID");
    return;
  }

  if (cmd === "/valider") {
    const id = text.split(/\s+/)[1];
    if (!id) {
      await reply(chatId, "Usage : /valider <id>");
      return;
    }
    await reply(chatId, "Utilise le panel admin pour valider si la logique métier complète est requise, ou l'API recharges.");
    return;
  }

  if (cmd === "/ip") {
    const sub = text.split(/\s+/)[1]?.toLowerCase();
    const arg = text.split(/\s+/)[2];
    if (sub === "list") {
      const ips = await listAdminIps();
      await reply(chatId, "IP : " + (ips.map((i) => "<code>" + escapeHtml(i) + "</code>").join(", ") || "—"));
      return;
    }
    if (sub === "add" && arg) {
      const res = await addAdminIp(arg);
      await reply(chatId, "Ajouté. Liste : " + res.all.join(", "));
      return;
    }
    if ((sub === "remove" || sub === "rm") && arg) {
      const res = await removeAdminIp(arg);
      await reply(chatId, "Retiré. Liste : " + res.all.join(", "));
      return;
    }
    await reply(chatId, "Usage : /ip list | /ip add x.x.x.x | /ip remove x.x.x.x");
    return;
  }

  if (await handleAdminOps({ chatId, admin, text })) return;

  await reply(chatId, "Commande inconnue. /menu");
}
