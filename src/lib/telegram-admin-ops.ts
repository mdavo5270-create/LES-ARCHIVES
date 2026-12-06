import { prisma } from "./prisma";
import { escapeHtml } from "./html";
import { sendAdminTelegramMessage, cleanAdminBotChatMessages } from "./telegram-admin";
import { adminAdjustCredits } from "./credits";

type AdminUser = {
  id: string;
  identifier: string;
  adminRole: string | null;
  role: string;
};

function isFullAdmin(admin: AdminUser) {
  return ["SUPER_ADMIN", "ADMIN"].includes(admin.adminRole || "ADMIN");
}
function canFinance(admin: AdminUser) {
  return ["SUPER_ADMIN", "ADMIN", "FINANCE_MANAGER"].includes(admin.adminRole || "ADMIN");
}
function canSupport(admin: AdminUser) {
  return ["SUPER_ADMIN", "ADMIN", "SUPPORT_AGENT", "FINANCE_MANAGER"].includes(
    admin.adminRole || "ADMIN"
  );
}
function canContent(admin: AdminUser) {
  return ["SUPER_ADMIN", "ADMIN", "CONTENT_MANAGER"].includes(admin.adminRole || "ADMIN");
}
function canInfra(admin: AdminUser) {
  return isFullAdmin(admin);
}

async function reply(chatId: string, message: string) {
  await sendAdminTelegramMessage({ chatId, message });
}

function roleLabel(role: string | null) {
  const map: Record<string, string> = {
    SUPER_ADMIN: "Super admin (tout)",
    ADMIN: "Admin (tout sauf rares actions super)",
    FINANCE_MANAGER: "Finance (crédits, recharges, revenus)",
    CONTENT_MANAGER: "Contenu (templates, catégories, annonces)",
    SUPPORT_AGENT: "Support (tickets, lecture clients, blocage)",
  };
  return map[role || "ADMIN"] || role || "ADMIN";
}

export async function handleAdminOps(params: {
  chatId: string;
  admin: AdminUser;
  text: string;
}): Promise<boolean> {
  const { chatId, admin, text } = params;
  const parts = text.trim().split(/\s+/);
  const cmd = (parts[0] || "").toLowerCase();
  const args = parts.slice(1);
  const rest = args.join(" ").trim();

  if (cmd === "/nettoyer" || cmd === "/clean" || cmd === "/purge") {
    const n = await cleanAdminBotChatMessages(chatId);
    const sub = (args[0] || "").toLowerCase();
    if (sub === "queue" || sub === "file") {
      if (!isFullAdmin(admin) && !canSupport(admin)) {
        await reply(chatId, "Purge file réservée support/admin.");
        return true;
      }
      const res = await prisma.telegramUpdate.deleteMany({
        where: { status: { in: ["PENDING", "FAILED", "PROCESSED"] } },
      });
      await reply(
        chatId,
        `🧹 Chat admin : ${n} msg bot supprimé(s).\nFile TelegramUpdate : ${res.count} ligne(s) effacée(s).`
      );
      return true;
    }
    await reply(
      chatId,
      n > 0
        ? `🧹 <b>Nettoyage bot admin</b>\n${n} message(s) supprimé(s).\n/nettoyer queue — vide aussi la file DB.`
        : `🧹 Nettoyage : peu de messages mémorisés.\n/nettoyer queue — purge file TelegramUpdate.\nTéléphone : ⋮ → Effacer l'historique.`
    );
    return true;
  }

  if (cmd === "/roles" || cmd === "/role") {
    await reply(
      chatId,
      [
        "<b>Rôles admin (garde limitée)</b>",
        "",
        "• <b>SUPER_ADMIN</b> — tout + redeploy + IP + settings",
        "• <b>ADMIN</b> — opérations courantes complètes",
        "• <b>FINANCE_MANAGER</b> — finance / recharges / credits",
        "• <b>CONTENT_MANAGER</b> — templates / catégories",
        "• <b>SUPPORT_AGENT</b> — tickets / users",
        "",
        `Ton rôle : <b>${escapeHtml(roleLabel(admin.adminRole))}</b>`,
      ].join("\n")
    );
    return true;
  }

  if (cmd === "/users" || cmd === "/find") {
    if (!canSupport(admin)) {
      await reply(chatId, "Non autorisé pour ton rôle.");
      return true;
    }
    const q = rest.trim();
    if (!q) {
      const total = await prisma.user.count({ where: { role: "USER" } });
      const blocked = await prisma.user.count({ where: { isBlocked: true } });
      await reply(
        chatId,
        `<b>Utilisateurs</b>\nTotal clients : <b>${total}</b>\nBloqués : <b>${blocked}</b>\n\nUsage : /users ARC… ou téléphone ou nom`
      );
      return true;
    }
    const users = await prisma.user.findMany({
      where: {
        OR: [
          { identifier: { contains: q, mode: "insensitive" } },
          { phone: { contains: q } },
          { firstName: { contains: q, mode: "insensitive" } },
          { lastName: { contains: q, mode: "insensitive" } },
        ],
      },
      take: 12,
      orderBy: { createdAt: "desc" },
      select: {
        identifier: true,
        firstName: true,
        lastName: true,
        phone: true,
        credits: true,
        isBlocked: true,
        role: true,
        adminRole: true,
      },
    });
    if (!users.length) {
      await reply(chatId, `Aucun résultat pour <code>${escapeHtml(q)}</code>`);
      return true;
    }
    const lines = users.map(
      (u) =>
        `<code>${escapeHtml(u.identifier)}</code> ${escapeHtml(u.firstName)} ${escapeHtml(u.lastName)}\n${escapeHtml(u.phone)} · ${u.credits} cr · ${u.isBlocked ? "⛔" : "✓"}`
    );
    await reply(chatId, `<b>Résultats</b>\n\n${lines.join("\n\n")}`);
    return true;
  }

  if (cmd === "/user") {
    if (!canSupport(admin)) {
      await reply(chatId, "Non autorisé.");
      return true;
    }
    const id = args[0];
    if (!id) {
      await reply(chatId, "Usage : /user ARC0000001");
      return true;
    }
    const user = await prisma.user.findFirst({
      where: { OR: [{ identifier: id }, { id }, { phone: id }] },
    });
    if (!user) {
      await reply(chatId, "Utilisateur introuvable.");
      return true;
    }
    const [purchases, docs, recharges] = await Promise.all([
      prisma.purchase.count({ where: { userId: user.id } }),
      prisma.generatedDocument.count({ where: { userId: user.id } }),
      prisma.recharge.count({ where: { userId: user.id, status: "PENDING" } }),
    ]);
    await reply(
      chatId,
      [
        `<b>${escapeHtml(user.identifier)}</b>`,
        `${escapeHtml(user.firstName)} ${escapeHtml(user.lastName)}`,
        `Tél : <code>${escapeHtml(user.phone)}</code>`,
        `Rôle : ${escapeHtml(user.role)} ${escapeHtml(user.adminRole || "")}`,
        `Crédits : <b>${user.credits}</b>`,
        `Bloqué : ${user.isBlocked ? "oui" : "non"}`,
        `Achats : ${purchases} · PDF : ${docs} · Recharges pending : ${recharges}`,
      ].join("\n")
    );
    return true;
  }

  if (cmd === "/bloquer" || cmd === "/debloquer") {
    if (!canSupport(admin) && !isFullAdmin(admin)) {
      await reply(chatId, "Non autorisé.");
      return true;
    }
    const id = args[0];
    if (!id) {
      await reply(chatId, `Usage : ${cmd} ARC0000001`);
      return true;
    }
    const user = await prisma.user.findFirst({ where: { OR: [{ identifier: id }, { id }] } });
    if (!user) {
      await reply(chatId, "Utilisateur introuvable.");
      return true;
    }
    if (user.role === "ADMIN" && !isFullAdmin(admin)) {
      await reply(chatId, "Seul un admin complet peut bloquer un admin.");
      return true;
    }
    const block = cmd === "/bloquer";
    await prisma.user.update({ where: { id: user.id }, data: { isBlocked: block } });
    await reply(chatId, `${block ? "⛔ Bloqué" : "✅ Débloqué"} : <code>${escapeHtml(user.identifier)}</code>`);
    return true;
  }

  if (cmd === "/credit" || cmd === "/debit") {
    if (!canFinance(admin)) {
      await reply(chatId, "Non autorisé (finance).");
      return true;
    }
    const [id, amountStr, ...motifParts] = args;
    const amount = Number(amountStr);
    const motif = motifParts.join(" ").trim() || "Ajustement admin bot";
    if (!id || !Number.isFinite(amount) || amount <= 0) {
      await reply(chatId, `Usage : ${cmd} ARC0000001 100 motif`);
      return true;
    }
    const user = await prisma.user.findFirst({ where: { OR: [{ identifier: id }, { id }] } });
    if (!user) {
      await reply(chatId, "Utilisateur introuvable.");
      return true;
    }
    try {
      const updated = await adminAdjustCredits(
        admin.id,
        user.id,
        amount,
        cmd === "/credit" ? "CREDIT" : "DEBIT",
        motif
      );
      await reply(
        chatId,
        `${cmd === "/credit" ? "➕" : "➖"} <code>${escapeHtml(user.identifier)}</code>\nMontant : <b>${amount}</b>\nNouveau solde : <b>${updated.credits}</b>`
      );
    } catch (e) {
      await reply(chatId, `Erreur : ${escapeHtml(e instanceof Error ? e.message : "échec")}`);
    }
    return true;
  }

  if (cmd === "/templates") {
    if (!canContent(admin) && !canSupport(admin)) {
      await reply(chatId, "Non autorisé.");
      return true;
    }
    const templates = await prisma.template.findMany({
      orderBy: { updatedAt: "desc" },
      take: 15,
      select: { slug: true, name: true, isPublished: true, temporaryPrice: true, permanentPrice: true },
    });
    if (!templates.length) {
      await reply(chatId, "Aucun template.");
      return true;
    }
    const lines = templates.map(
      (t) =>
        `${t.isPublished ? "🟢" : "⚪"} <code>${escapeHtml(t.slug)}</code> ${escapeHtml(t.name)}\nT:${t.temporaryPrice} / D:${t.permanentPrice}`
    );
    await reply(chatId, `<b>Templates</b>\n\n${lines.join("\n\n")}`);
    return true;
  }

  if (cmd === "/health") {
    const base = process.env.NEXTAUTH_URL || "https://les-archives.vercel.app";
    try {
      const res = await fetch(`${base.replace(/\/$/, "")}/api/health`, { cache: "no-store" });
      const body = await res.text();
      await reply(chatId, `<b>Health</b>\nHTTP ${res.status}\n<code>${escapeHtml(body.slice(0, 400))}</code>`);
    } catch (error) {
      await reply(chatId, `Health erreur : ${escapeHtml(error instanceof Error ? error.message : "fail")}`);
    }
    return true;
  }

  if (cmd === "/db") {
    if (!canSupport(admin) && !canFinance(admin) && !isFullAdmin(admin)) {
      await reply(chatId, "Non autorisé.");
      return true;
    }
    const sub = (args[0] || "ping").toLowerCase();
    if (sub === "ping") {
      const t0 = Date.now();
      await prisma.$queryRaw`SELECT 1`;
      await reply(chatId, `DB OK · ${Date.now() - t0} ms`);
      return true;
    }
    if (sub === "counts") {
      const [users, templates, recharges, docs, pendingTg] = await Promise.all([
        prisma.user.count(),
        prisma.template.count(),
        prisma.recharge.count({ where: { status: "PENDING" } }),
        prisma.generatedDocument.count(),
        prisma.telegramUpdate.count({ where: { status: "PENDING" } }),
      ]);
      await reply(
        chatId,
        `<b>DB counts</b>\nUsers ${users}\nTemplates ${templates}\nRecharges PENDING ${recharges}\nPDF ${docs}\nTelegram queue PENDING ${pendingTg}`
      );
      return true;
    }
    await reply(chatId, "Usage : /db ping | /db counts");
    return true;
  }

  if (cmd === "/queue" || cmd === "/tgqueue") {
    if (!isFullAdmin(admin) && !canSupport(admin)) {
      await reply(chatId, "Non autorisé.");
      return true;
    }
    const groups = await prisma.telegramUpdate.groupBy({ by: ["status"], _count: true });
    const lines = groups.map((g) => `${g.status}: ${g._count}`);
    await reply(chatId, `<b>File Telegram user</b>\n${lines.join("\n") || "vide"}`);
    return true;
  }

  if (cmd === "/deploy") {
    const base = (process.env.NEXTAUTH_URL || "https://les-archives.vercel.app").replace(/\/$/, "");
    let health = "?";
    try {
      const res = await fetch(`${base}/api/health`, { cache: "no-store" });
      health = `${res.status} ${await res.text()}`;
    } catch (error) {
      health = error instanceof Error ? error.message : "erreur";
    }
    await reply(
      chatId,
      `<b>Déploiement</b>\nSite : ${escapeHtml(base)}\nHealth : ${escapeHtml(health.slice(0, 300))}\n/deploy list · /deploy redeploy (si VERCEL_TOKEN)`
    );
    return true;
  }

  return false;
}
