import bcrypt from "bcryptjs";
import { prisma } from "./prisma";
import { escapeHtml } from "./html";
import { sendAdminTelegramMessage, getAdminBotUsername } from "./telegram-admin";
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
    "/login &lt;IDENTIFIANT&gt; — lier ce chat (ensuite envoie le mot de passe)",
    "/logout — détacher ce chat",
    "/menu — commandes",
    "/stats — indicateurs du jour",
    "/recharges — recharges en attente",
    "/valider &lt;id&gt; — approuver une recharge",
    "/rejeter &lt;id&gt; [motif] — rejeter",
    "/assistance — tickets ouverts",
    "/ip list — IP autorisées panel admin",
    "/ip add &lt;x.x.x.x&gt; — autoriser une IP",
    "/ip remove &lt;x.x.x.x&gt; — retirer une IP (hors env Vercel)",
    "/whoami — compte lié",
    "/users [recherche] — comptes",
    "/user ID — fiche",
    "/bloquer ID — /debloquer ID",
    "/credit ID montant motif",
    "/debit ID montant motif",
    "/templates — catalogue publié",
    "/health — santé du site",
    "/db ping | counts | user ID",
    "/deploy — production (list / redeploy si token)",
  ].join("\n");
}

async function requireLinkedAdmin(chatId: string) {
  const admin = await prisma.user.findFirst({
    where: {
      role: "ADMIN",
      isBlocked: false,
      telegramAdminChatId: chatId,
    },
  });
  return admin;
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
        const cmd = parts[0].split("@")[0].toLowerCase();
        return [cmd, ...parts.slice(1)].join(" ");
      })()
    : rawText;

  if (!text && !update.callback_query) return;

  // Suivi saisie mot de passe après /login IDENTIFIER
  const pending = pendingLogin.get(chatId);
  if (pending && text && !text.startsWith("/")) {
    if (Date.now() > pending.expires) {
      pendingLogin.delete(chatId);
      await reply(chatId, "Session de liaison expirée. Recommence avec /login IDENTIFIANT");
      return;
    }
    const user = await prisma.user.findFirst({
      where: { identifier: pending.identifier, role: "ADMIN", isBlocked: false },
    });
    pendingLogin.delete(chatId);
    if (!user) {
      await reply(chatId, "Compte admin introuvable.");
      return;
    }
    const ok = await bcrypt.compare(text, user.passwordHash);
    // Essaye de supprimer le message contenant le mot de passe
    if (msg?.message_id) {
      const token = process.env.TELEGRAM_ADMIN_BOT_TOKEN;
      if (token) {
        await fetch(`https://api.telegram.org/bot${token}/deleteMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id: chatId, message_id: msg.message_id }),
        }).catch(() => null);
      }
    }
    if (!ok) {
      await prisma.auditLog.create({
        data: {
          userId: user.id,
          action: "ADMIN_BOT_LOGIN_FAILED",
          entity: "User",
          entityId: user.id,
          details: { chatId },
        },
      });
      await reply(chatId, "Mot de passe incorrect.");
      return;
    }
    await prisma.$transaction([
      prisma.user.updateMany({
        where: { telegramAdminChatId: chatId, id: { not: user.id } },
        data: { telegramAdminChatId: null },
      }),
      prisma.user.update({
        where: { id: user.id },
        data: { telegramAdminChatId: chatId },
      }),
      prisma.auditLog.create({
        data: {
          userId: user.id,
          action: "ADMIN_BOT_LINKED",
          entity: "User",
          entityId: user.id,
          details: { chatId, username: msg?.from?.username },
        },
      }),
    ]);
    await reply(
      chatId,
      `✅ Lié à <b>${escapeHtml(user.identifier)}</b> (${escapeHtml(user.adminRole || "ADMIN")}).\n${helpText()}`
    );
    return;
  }

  const cmd = text.split(/\s+/)[0]?.toLowerCase() || "";
  const args = text.slice(cmd.length).trim();

  if (cmd === "/start" || cmd === "/help" || cmd === "/menu") {
    await reply(
      chatId,
      `Bot admin <b>@${escapeHtml(getAdminBotUsername())}</b>\n\n${helpText()}\n\nLiaison requise avant toute action sensible.`
    );
    return;
  }

  if (cmd === "/login") {
    const identifier = args.trim().toUpperCase();
    if (!identifier) {
      await reply(chatId, "Usage : /login ARC0000001");
      return;
    }
    const user = await prisma.user.findFirst({
      where: { identifier, role: "ADMIN", isBlocked: false },
      select: { id: true },
    });
    if (!user) {
      await reply(chatId, "Identifiant admin inconnu.");
      return;
    }
    pendingLogin.set(chatId, { identifier, expires: Date.now() + 3 * 60 * 1000 });
    await reply(chatId, "Envoie maintenant ton <b>mot de passe</b> admin (il sera effacé si possible). Valable 3 min.");
    return;
  }

  if (cmd === "/logout") {
    await prisma.user.updateMany({
      where: { telegramAdminChatId: chatId },
      data: { telegramAdminChatId: null },
    });
    await reply(chatId, "Chat détaché.");
    return;
  }

  const admin = await requireLinkedAdmin(chatId);
  if (!admin) {
    await reply(chatId, "Non autorisé. Lie d'abord ton compte : /login TON_IDENTIFIANT");
    return;
  }

  if (cmd === "/whoami") {
    await reply(
      chatId,
      `Compte : <b>${escapeHtml(admin.identifier)}</b>\nRôle : ${escapeHtml(admin.adminRole || "ADMIN")}\nChat : <code>${escapeHtml(chatId)}</code>`
    );
    return;
  }

  if (cmd === "/stats") {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const [
      users,
      pendingRecharges,
      openAssist,
      docsToday,
      rechargesToday,
      purchasesToday,
    ] = await Promise.all([
      prisma.user.count({ where: { role: "USER" } }),
      prisma.recharge.count({ where: { status: "PENDING" } }),
      prisma.assistanceRequest.count({ where: { status: { in: ["OPEN", "IN_PROGRESS", "WAITING"] } } }),
      prisma.generatedDocument.count({ where: { createdAt: { gte: start } } }),
      prisma.recharge.count({ where: { status: "APPROVED", processedAt: { gte: start } } }),
      prisma.purchase.count({ where: { createdAt: { gte: start } } }),
    ]);
    await reply(
      chatId,
      [
        "<b>Stats</b>",
        `Utilisateurs : ${users}`,
        `Recharges en attente : ${pendingRecharges}`,
        `Assistance ouverte : ${openAssist}`,
        `PDF aujourd'hui : ${docsToday}`,
        `Recharges validées (jour) : ${rechargesToday}`,
        `Achats (jour) : ${purchasesToday}`,
      ].join("\n")
    );
    return;
  }

  if (cmd === "/recharges") {
    const list = await prisma.recharge.findMany({
      where: { status: "PENDING" },
      orderBy: { createdAt: "asc" },
      take: 15,
      include: { user: { select: { identifier: true, phone: true, firstName: true, lastName: true } } },
    });
    if (!list.length) {
      await reply(chatId, "Aucune recharge en attente.");
      return;
    }
    const lines = list.map((r) => {
      const u = r.user;
      return [
        `<code>${r.id}</code>`,
        `${escapeHtml(u.identifier)} — ${escapeHtml(u.firstName)} ${escapeHtml(u.lastName)}`,
        `${r.amountFcfa.toLocaleString("fr-FR")} FCFA → ${r.credits} cr.`,
        r.paymentRef ? `Réf: ${escapeHtml(r.paymentRef)}` : "Réf: —",
        `/valider ${r.id}`,
        `/rejeter ${r.id}`,
      ].join("\n");
    });
    await reply(chatId, `<b>Recharges PENDING (${list.length})</b>\n\n${lines.join("\n\n")}`);
    return;
  }

  if (cmd === "/valider") {
    const id = args.trim().split(/\s+/)[0];
    if (!id) {
      await reply(chatId, "Usage : /valider &lt;id_recharge&gt;");
      return;
    }
    try {
      const result = await prisma.$transaction(
        async (tx) => {
          const target = await tx.recharge.findUnique({ where: { id }, select: { userId: true } });
          if (target && target.userId === admin.id) {
            throw new Error("Tu ne peux pas valider ta propre recharge.");
          }
          const lock = await tx.recharge.updateMany({
            where: { id, status: "PENDING" },
            data: {
              status: "APPROVED",
              adminNote: "Validé via bot admin Telegram",
              processedById: admin.id,
              processedAt: new Date(),
            },
          });
          if (lock.count === 0) {
            const exists = await tx.recharge.findUnique({ where: { id } });
            throw new Error(exists ? "Déjà traitée" : "Introuvable");
          }
          const recharge = await tx.recharge.findUniqueOrThrow({ where: { id } });
          const updatedUser = await tx.user.update({
            where: { id: recharge.userId },
            data: {
              credits: { increment: recharge.credits },
              totalRecharged: { increment: recharge.credits },
            },
          });
          await tx.transaction.create({
            data: {
              userId: recharge.userId,
              type: "RECHARGE",
              amount: recharge.credits,
              balanceAfter: updatedUser.credits,
              description: `Recharge validée (bot) — ${recharge.amountFcfa} FCFA`,
              status: "COMPLETED",
              rechargeId: recharge.id,
              metadata: { via: "admin_bot", rechargeId: recharge.id },
            },
          });
          await tx.auditLog.create({
            data: {
              userId: admin.id,
              action: "RECHARGE_APPROVED",
              entity: "Recharge",
              entityId: id,
              details: {
                via: "admin_bot",
                targetUserId: recharge.userId,
                credits: recharge.credits,
                amountFcfa: recharge.amountFcfa,
              },
            },
          });
          return { recharge, updatedUser };
        },
        { maxWait: 10000, timeout: 25000 }
      );
      await createNotification(result.recharge.userId, {
        type: "RECHARGE",
        title: "Portefeuille crédité",
        message: `Votre recharge de ${result.recharge.amountFcfa.toLocaleString("fr-FR")} FCFA a été validée. +${result.recharge.credits} crédits. Solde : ${result.updatedUser.credits}.`,
        link: "/mon-compte",
      });
      await reply(
        chatId,
        `✅ Recharge validée. +${result.recharge.credits} cr. (solde user ${result.updatedUser.credits})`
      );
    } catch (err: unknown) {
      await reply(chatId, `Erreur : ${escapeHtml(err instanceof Error ? err.message : "échec")}`);
    }
    return;
  }

  if (cmd === "/rejeter") {
    const parts = args.trim().split(/\s+/);
    const id = parts[0];
    const motif = parts.slice(1).join(" ").trim() || "Paiement non confirmé";
    if (!id) {
      await reply(chatId, "Usage : /rejeter &lt;id&gt; [motif]");
      return;
    }
    const lock = await prisma.recharge.updateMany({
      where: { id, status: "PENDING" },
      data: {
        status: "REJECTED",
        adminNote: motif.slice(0, 300),
        processedById: admin.id,
        processedAt: new Date(),
      },
    });
    if (lock.count === 0) {
      await reply(chatId, "Impossible de rejeter (déjà traitée ou introuvable).");
      return;
    }
    const recharge = await prisma.recharge.findUnique({ where: { id } });
    if (recharge) {
      await prisma.auditLog.create({
        data: {
          userId: admin.id,
          action: "RECHARGE_REJECTED",
          entity: "Recharge",
          entityId: id,
          details: { via: "admin_bot", motif, targetUserId: recharge.userId },
        },
      });
      await createNotification(recharge.userId, {
        type: "RECHARGE",
        title: "Demande de recharge rejetée",
        message: `Votre demande de ${recharge.amountFcfa.toLocaleString("fr-FR")} FCFA a été rejetée. Motif : ${motif}.`,
        link: "/mon-compte/recharger",
        forceTelegram: true,
      });
    }
    await reply(chatId, "❌ Recharge rejetée.");
    return;
  }

  if (cmd === "/assistance") {
    const tickets = await prisma.assistanceRequest.findMany({
      where: { status: { in: ["OPEN", "IN_PROGRESS", "WAITING"] } },
      orderBy: { createdAt: "asc" },
      take: 10,
    });
    if (!tickets.length) {
      await reply(chatId, "Aucun ticket ouvert.");
      return;
    }
    const lines = tickets.map(
      (t) =>
        `<code>${t.id.slice(0, 8)}</code> [${escapeHtml(t.status)}] ${escapeHtml(t.category)}\n${escapeHtml(t.firstName)} ${escapeHtml(t.lastName)} — ${escapeHtml(t.phone)}\n${escapeHtml(t.message.slice(0, 120))}`
    );
    await reply(chatId, `<b>Assistance</b>\n\n${lines.join("\n\n")}`);
    return;
  }

  if (cmd === "/ip") {
    const sub = args.trim().split(/\s+/);
    const action = (sub[0] || "list").toLowerCase();
    if (action === "list") {
      const { env, extra, all } = await listAdminIps();
      await reply(
        chatId,
        [
          "<b>IP panel admin</b>",
          `Env Vercel (${env.length}) : ${env.map((i) => `<code>${escapeHtml(i)}</code>`).join(", ") || "—"}`,
          `Extra bot (${extra.length}) : ${extra.map((i) => `<code>${escapeHtml(i)}</code>`).join(", ") || "—"}`,
          `Effectif : ${all.length}`,
        ].join("\n")
      );
      return;
    }
    if (action === "add") {
      const ip = sub[1];
      if (!ip) {
        await reply(chatId, "Usage : /ip add 1.2.3.4");
        return;
      }
      const res = await addAdminIp(ip);
      await prisma.auditLog.create({
        data: {
          userId: admin.id,
          action: "ADMIN_IP_ADD",
          details: { ip, ok: res.ok, via: "admin_bot" },
        },
      });
      if (!res.ok) {
        await reply(chatId, `Erreur : ${escapeHtml(res.error || "?")}`);
        return;
      }
      await reply(
        chatId,
        `✅ IP ajoutée (prise en compte ~15s côté middleware si SERVICE_ROLE configuré).\nListe : ${res.all.map((i) => `<code>${escapeHtml(i)}</code>`).join(", ")}`
      );
      return;
    }
    if (action === "remove" || action === "rm" || action === "del") {
      const ip = sub[1];
      if (!ip) {
        await reply(chatId, "Usage : /ip remove 1.2.3.4");
        return;
      }
      const res = await removeAdminIp(ip);
      await prisma.auditLog.create({
        data: {
          userId: admin.id,
          action: "ADMIN_IP_REMOVE",
          details: { ip, ok: res.ok, via: "admin_bot" },
        },
      });
      if (!res.ok) {
        await reply(chatId, `Erreur : ${escapeHtml(res.error || "?")}`);
        return;
      }
      await reply(chatId, `IP retirée. Liste : ${res.all.map((i) => `<code>${escapeHtml(i)}</code>`).join(", ") || "—"}`);
      return;
    }
    await reply(chatId, "Usage : /ip list | /ip add x.x.x.x | /ip remove x.x.x.x");
    return;
  }

  if (await handleAdminOps({ chatId, admin, text })) return;

  await reply(chatId, `Commande inconnue. /menu`);
}
