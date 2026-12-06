import { prisma } from "./prisma";
import { escapeHtml } from "./html";
import { sendAdminTelegramMessage } from "./telegram-admin";
import { adminAdjustCredits } from "./credits";

type AdminUser = {
  id: string;
  identifier: string;
  adminRole: string | null;
  role: string;
};

/** SUPER_ADMIN + ADMIN : tout */
function isFullAdmin(admin: AdminUser) {
  return ["SUPER_ADMIN", "ADMIN"].includes(admin.adminRole || "ADMIN");
}
/** Finance : recharges, crédits, revenus */
function canFinance(admin: AdminUser) {
  return ["SUPER_ADMIN", "ADMIN", "FINANCE_MANAGER"].includes(admin.adminRole || "ADMIN");
}
/** Support : tickets, lecture users, blocage soft */
function canSupport(admin: AdminUser) {
  return ["SUPER_ADMIN", "ADMIN", "SUPPORT_AGENT", "FINANCE_MANAGER"].includes(
    admin.adminRole || "ADMIN"
  );
}
/** Contenu : templates, catégories, annonces */
function canContent(admin: AdminUser) {
  return ["SUPER_ADMIN", "ADMIN", "CONTENT_MANAGER"].includes(admin.adminRole || "ADMIN");
}
/** Infra : deploy, IP, settings sensibles */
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

  if (cmd === "/roles" || cmd === "/role") {
    await reply(
      chatId,
      [
        "<b>Rôles admin (garde limitée)</b>",
        "",
        "• <b>SUPER_ADMIN</b> — tout + redeploy + IP + settings",
        "• <b>ADMIN</b> — opérations courantes complètes",
        "• <b>FINANCE_MANAGER</b> — /recharges /valider /credit /debit /revenue /tx",
        "• <b>CONTENT_MANAGER</b> — /templates /categories /packages /annonces",
        "• <b>SUPPORT_AGENT</b> — /assistance /ticket /users /user /bloquer",
        "",
        `Ton rôle : <b>${escapeHtml(roleLabel(admin.adminRole))}</b>`,
        "Les commandes hors périmètre répondent « non autorisé ».",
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
          { email: { contains: q, mode: "insensitive" } },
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
        `<code>${escapeHtml(u.identifier)}</code> ${escapeHtml(u.firstName)} ${escapeHtml(u.lastName)}\n${escapeHtml(u.phone)} · ${u.credits} cr · ${u.isBlocked ? "⛔" : "✓"}${u.role === "ADMIN" ? " [admin]" : ""}`
    );
    await reply(chatId, `<b>Résultats</b>\n\n${lines.join("\n\n")}`);
    return true;
  }

  if (cmd === "/user") {
    if (!canSupport(admin)) {
      await reply(chatId, "Non autorisé pour ton rôle.");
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
        `Telegram user : ${user.telegramChatId || "—"}`,
        `Telegram admin : ${user.telegramAdminChatId || "—"}`,
        `Achats : ${purchases} · PDF : ${docs} · Recharges pending : ${recharges}`,
        `Créé : ${user.createdAt.toISOString().slice(0, 10)}`,
      ].join("\n")
    );
    return true;
  }

  if (cmd === "/bloquer" || cmd === "/debloquer") {
    if (!canSupport(admin) && !isFullAdmin(admin)) {
      await reply(chatId, "Non autorisé pour ton rôle.");
      return true;
    }
    const id = args[0];
    if (!id) {
      await reply(chatId, `Usage : ${cmd} ARC0000001`);
      return true;
    }
    const user = await prisma.user.findFirst({
      where: { OR: [{ identifier: id }, { id }] },
    });
    if (!user) {
      await reply(chatId, "Utilisateur introuvable.");
      return true;
    }
    if (user.role === "ADMIN" && !isFullAdmin(admin)) {
      await reply(chatId, "Seul un admin complet peut bloquer un compte admin.");
      return true;
    }
    const block = cmd === "/bloquer";
    await prisma.user.update({ where: { id: user.id }, data: { isBlocked: block } });
    await prisma.auditLog.create({
      data: {
        userId: admin.id,
        action: block ? "ADMIN_BOT_BLOCK_USER" : "ADMIN_BOT_UNBLOCK_USER",
        details: { target: user.identifier },
      },
    });
    await reply(chatId, `${block ? "⛔ Bloqué" : "✅ Débloqué"} : <code>${escapeHtml(user.identifier)}</code>`);
    return true;
  }

  if (cmd === "/credit" || cmd === "/debit") {
    if (!canFinance(admin)) {
      await reply(chatId, "Non autorisé (finance requise).");
      return true;
    }
    const [id, amountStr, ...motifParts] = args;
    const amount = Number(amountStr);
    const motif = motifParts.join(" ").trim() || "Ajustement admin bot";
    if (!id || !Number.isFinite(amount) || amount <= 0) {
      await reply(chatId, `Usage : ${cmd} ARC0000001 100 motif`);
      return true;
    }
    const user = await prisma.user.findFirst({
      where: { OR: [{ identifier: id }, { id }] },
    });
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
        `${cmd === "/credit" ? "➕" : "➖"} <code>${escapeHtml(user.identifier)}</code>\nMontant : <b>${amount}</b>\nNouveau solde : <b>${updated.credits}</b>\nMotif : ${escapeHtml(motif)}`
      );
    } catch (e) {
      await reply(chatId, `Erreur : ${escapeHtml(e instanceof Error ? e.message : "échec")}`);
    }
    return true;
  }

  if (cmd === "/templates") {
    if (!canContent(admin) && !canSupport(admin)) {
      await reply(chatId, "Non autorisé pour ton rôle.");
      return true;
    }
    const templates = await prisma.template.findMany({
      orderBy: { updatedAt: "desc" },
      take: 15,
      select: {
        slug: true,
        name: true,
        isPublished: true,
        temporaryPrice: true,
        permanentPrice: true,
      },
    });
    if (!templates.length) {
      await reply(chatId, "Aucun template.");
      return true;
    }
    const lines = templates.map(
      (t) =>
        `${t.isPublished ? "🟢" : "⚪"} <code>${escapeHtml(t.slug)}</code> ${escapeHtml(t.name)}\nT:${t.temporaryPrice} / D:${t.permanentPrice}`
    );
    await reply(chatId, `<b>Templates</b> (15 max)\n\n${lines.join("\n\n")}`);
    return true;
  }

  if (cmd === "/template") {
    if (!canContent(admin) && !canSupport(admin)) {
      await reply(chatId, "Non autorisé.");
      return true;
    }
    const slug = args[0];
    if (!slug) {
      await reply(chatId, "Usage : /template slug");
      return true;
    }
    const t = await prisma.template.findFirst({
      where: { OR: [{ slug }, { id: slug }] },
    });
    if (!t) {
      await reply(chatId, "Template introuvable.");
      return true;
    }
    await reply(
      chatId,
      [
        `<b>${escapeHtml(t.name)}</b>`,
        `Slug : <code>${escapeHtml(t.slug)}</code>`,
        `Publié : ${t.isPublished ? "oui" : "non"}`,
        `Prix 24h : ${t.temporaryPrice} · Définitif : ${t.permanentPrice}`,
        `MAJ : ${t.updatedAt.toISOString().slice(0, 16)}`,
      ].join("\n")
    );
    return true;
  }

  if (cmd === "/publish" || cmd === "/unpublish") {
    if (!canContent(admin)) {
      await reply(chatId, "Réservé CONTENT_MANAGER / ADMIN.");
      return true;
    }
    const slug = args[0];
    if (!slug) {
      await reply(chatId, `Usage : ${cmd} slug`);
      return true;
    }
    const t = await prisma.template.findFirst({ where: { OR: [{ slug }, { id: slug }] } });
    if (!t) {
      await reply(chatId, "Template introuvable.");
      return true;
    }
    const isPublished = cmd === "/publish";
    await prisma.template.update({ where: { id: t.id }, data: { isPublished } });
    await prisma.auditLog.create({
      data: {
        userId: admin.id,
        action: isPublished ? "ADMIN_BOT_PUBLISH_TEMPLATE" : "ADMIN_BOT_UNPUBLISH_TEMPLATE",
        details: { slug: t.slug },
      },
    });
    await reply(chatId, `${isPublished ? "🟢 Publié" : "⚪ Dépublié"} : <code>${escapeHtml(t.slug)}</code>`);
    return true;
  }

  if (cmd === "/categories") {
    if (!canContent(admin) && !isFullAdmin(admin)) {
      await reply(chatId, "Non autorisé.");
      return true;
    }
    const cats = await prisma.category.findMany({
      orderBy: { name: "asc" },
      include: { _count: { select: { templates: true } } },
    });
    const lines = cats.map(
      (c) => `• ${escapeHtml(c.name)} (<code>${escapeHtml(c.slug)}</code>) — ${c._count.templates} tpl`
    );
    await reply(chatId, `<b>Catégories</b>\n${lines.join("\n") || "Aucune"}`);
    return true;
  }

  if (cmd === "/packages") {
    if (!canFinance(admin) && !canContent(admin)) {
      await reply(chatId, "Non autorisé.");
      return true;
    }
    const packs = await prisma.creditPackage.findMany({ orderBy: { credits: "asc" } });
    const lines = packs.map(
      (p) =>
        `${p.isActive ? "🟢" : "⚪"} ${p.credits} cr · ${p.amountFcfa} FCFA <code>${p.id.slice(0, 8)}</code>`
    );
    await reply(chatId, `<b>Packs crédits</b>\n${lines.join("\n") || "Aucun"}`);
    return true;
  }

  if (cmd === "/annonces" || cmd === "/announcements") {
    if (!canContent(admin) && !canSupport(admin)) {
      await reply(chatId, "Non autorisé.");
      return true;
    }
    const rows = await prisma.announcement.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
    });
    const lines = rows.map(
      (a) =>
        `• ${escapeHtml(a.title).slice(0, 60)}\n<code>${a.id.slice(0, 8)}</code> ${a.createdAt.toISOString().slice(0, 10)} · ${a.recipientCount} dest.`
    );
    await reply(chatId, `<b>Annonces</b>\n${lines.join("\n\n") || "Aucune"}`);
    return true;
  }

  if (cmd === "/ticket") {
    if (!canSupport(admin)) {
      await reply(chatId, "Non autorisé.");
      return true;
    }
    const id = args[0];
    if (!id) {
      await reply(chatId, "Usage : /ticket <id>");
      return true;
    }
    const t = await prisma.assistanceRequest.findFirst({
      where: { OR: [{ id }, { id: { startsWith: id } }] },
      include: { user: { select: { identifier: true, phone: true, firstName: true, lastName: true } } },
    });
    if (!t) {
      await reply(chatId, "Ticket introuvable.");
      return true;
    }
    await reply(
      chatId,
      [
        `<b>Ticket</b> <code>${t.id.slice(0, 10)}</code>`,
        `Statut : ${escapeHtml(t.status)} · ${escapeHtml(t.category)}`,
        `Client : ${escapeHtml(t.user?.identifier || "")} ${escapeHtml(t.firstName)} ${escapeHtml(t.lastName)}`,
        `Tél : ${escapeHtml(t.phone)}`,
        "",
        escapeHtml(t.message.slice(0, 800)),
      ].join("\n")
    );
    return true;
  }

  if (cmd === "/close_ticket" || cmd === "/fermer") {
    if (!canSupport(admin)) {
      await reply(chatId, "Non autorisé.");
      return true;
    }
    const id = args[0];
    if (!id) {
      await reply(chatId, "Usage : /fermer <id_ticket>");
      return true;
    }
    const t = await prisma.assistanceRequest.findFirst({
      where: { OR: [{ id }, { id: { startsWith: id } }] },
    });
    if (!t) {
      await reply(chatId, "Ticket introuvable.");
      return true;
    }
    await prisma.assistanceRequest.update({
      where: { id: t.id },
      data: { status: "CLOSED" },
    });
    await reply(chatId, `Ticket <code>${t.id.slice(0, 10)}</code> fermé.`);
    return true;
  }

  if (cmd === "/revenue" || cmd === "/revenus") {
    if (!canFinance(admin)) {
      await reply(chatId, "Non autorisé (finance).");
      return true;
    }
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const [rechargesToday, txToday, pending] = await Promise.all([
      prisma.recharge.aggregate({
        where: { status: "APPROVED", updatedAt: { gte: start } },
        _sum: { credits: true },
        _count: true,
      }),
      prisma.transaction.aggregate({
        where: { createdAt: { gte: start }, status: "COMPLETED" },
        _sum: { amount: true },
        _count: true,
      }),
      prisma.recharge.count({ where: { status: "PENDING" } }),
    ]);
    await reply(
      chatId,
      [
        "<b>Revenus / flux (aujourd’hui)</b>",
        `Recharges approuvées : ${rechargesToday._count} · ${rechargesToday._sum.credits || 0} cr`,
        `Transactions : ${txToday._count} · volume ${txToday._sum.amount || 0}`,
        `Recharges en attente : <b>${pending}</b>`,
      ].join("\n")
    );
    return true;
  }

  if (cmd === "/tx" || cmd === "/transactions") {
    if (!canFinance(admin)) {
      await reply(chatId, "Non autorisé (finance).");
      return true;
    }
    const rows = await prisma.transaction.findMany({
      orderBy: { createdAt: "desc" },
      take: 10,
      include: { user: { select: { identifier: true } } },
    });
    const lines = rows.map(
      (r) =>
        `<code>${r.id.slice(0, 8)}</code> ${escapeHtml(r.type)} ${r.amount} · ${escapeHtml(r.user?.identifier || "?")}\n${escapeHtml((r.description || "").slice(0, 40))}`
    );
    await reply(chatId, `<b>Dernières transactions</b>\n\n${lines.join("\n\n") || "Aucune"}`);
    return true;
  }

  if (cmd === "/audit" || cmd === "/journaux") {
    if (!isFullAdmin(admin)) {
      await reply(chatId, "Réservé ADMIN / SUPER_ADMIN.");
      return true;
    }
    const n = Math.min(Number(args[0]) || 8, 20);
    const rows = await prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: n,
      include: { user: { select: { identifier: true } } },
    });
    const lines = rows.map(
      (r) =>
        `${r.createdAt.toISOString().slice(11, 19)} <code>${escapeHtml(r.action)}</code>\n${escapeHtml(r.user?.identifier || "?")}`
    );
    await reply(chatId, `<b>Audit</b> (${n})\n\n${lines.join("\n\n") || "Vide"}`);
    return true;
  }

  if (cmd === "/admins") {
    if (!isFullAdmin(admin)) {
      await reply(chatId, "Réservé ADMIN / SUPER_ADMIN.");
      return true;
    }
    const admins = await prisma.user.findMany({
      where: { role: "ADMIN" },
      select: {
        identifier: true,
        firstName: true,
        lastName: true,
        adminRole: true,
        isBlocked: true,
        telegramAdminChatId: true,
      },
      orderBy: { identifier: "asc" },
    });
    const lines = admins.map(
      (a) =>
        `<code>${escapeHtml(a.identifier)}</code> ${escapeHtml(a.adminRole || "")}\n${escapeHtml(a.firstName)} ${escapeHtml(a.lastName)} · TG:${a.telegramAdminChatId ? "lié" : "—"} ${a.isBlocked ? "⛔" : ""}`
    );
    await reply(chatId, `<b>Équipe admin</b>\n\n${lines.join("\n\n")}`);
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
    if (sub === "user" && args[1]) {
      const u = await prisma.user.findFirst({
        where: { OR: [{ identifier: args[1] }, { id: args[1] }] },
        select: { identifier: true, credits: true, isBlocked: true, createdAt: true },
      });
      await reply(
        chatId,
        u
          ? `<code>${escapeHtml(u.identifier)}</code> · ${u.credits} cr · ${u.isBlocked ? "bloqué" : "ok"} · ${u.createdAt.toISOString().slice(0, 10)}`
          : "Introuvable"
      );
      return true;
    }
    await reply(chatId, "Usage : /db ping | /db counts | /db user ID\nPas de SQL libre (sécurité).");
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
    const token = process.env.VERCEL_TOKEN;
    const project = process.env.VERCEL_PROJECT_ID || "prj_jLNrpw9u7TBSVL4aopZjJANHBStc";
    const team = process.env.VERCEL_TEAM_ID || "team_7TByuW97xSpO1Xsr9EjVPHGO";
    let deployLine = "VERCEL_TOKEN absent : redeploy distant non activé.";
    if (token && args[0] === "list") {
      const res = await fetch(
        `https://api.vercel.com/v6/deployments?projectId=${project}&teamId=${team}&limit=3&target=production`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data = await res.json().catch(() => ({}));
      const rows = (data.deployments || []).slice(0, 3).map(
        (d: { readyState?: string; meta?: { githubCommitMessage?: string } }) =>
          `${d.readyState || "?"} ${d.meta?.githubCommitMessage || ""}`
      );
      deployLine = rows.join("\n") || `API ${res.status}`;
    } else if (token && args[0] === "redeploy") {
      if (!canInfra(admin)) {
        await reply(chatId, "Redeploy réservé ADMIN / SUPER_ADMIN.");
        return true;
      }
      const res = await fetch(`https://api.vercel.com/v13/deployments?teamId=${team}&forceNew=1`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "les-archives",
          project,
          target: "production",
          gitSource: {
            type: "github",
            org: "mdavo5270-create",
            repo: "LES-ARCHIVES",
            ref: "main",
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      deployLine = res.ok
        ? `Redeploy lancé : ${data.id || data.url || "ok"}`
        : `Échec ${res.status} ${escapeHtml(JSON.stringify(data).slice(0, 300))}`;
      await prisma.auditLog.create({
        data: {
          userId: admin.id,
          action: "ADMIN_BOT_REDEPLOY",
          details: { ok: res.ok, status: res.status },
        },
      });
    }
    await reply(
      chatId,
      `<b>Déploiement</b>\nSite : ${escapeHtml(base)}\nHealth : ${escapeHtml(health.slice(0, 300))}\n${escapeHtml(deployLine)}\n\n/deploy list — 3 derniers (si VERCEL_TOKEN)\n/deploy redeploy — relance production`
    );
    return true;
  }

  if (cmd === "/queue" || cmd === "/tgqueue") {
    if (!isFullAdmin(admin) && !canSupport(admin)) {
      await reply(chatId, "Non autorisé.");
      return true;
    }
    const groups = await prisma.telegramUpdate.groupBy({
      by: ["status"],
      _count: true,
    });
    const lines = groups.map((g) => `${g.status}: ${g._count}`);
    await reply(chatId, `<b>File Telegram user</b>\n${lines.join("\n") || "vide"}`);
    return true;
  }

  return false;
}
