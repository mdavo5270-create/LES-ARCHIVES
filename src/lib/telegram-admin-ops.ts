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

function canFinance(admin: AdminUser) {
  return ["SUPER_ADMIN", "ADMIN", "FINANCE_MANAGER"].includes(admin.adminRole || "ADMIN");
}

function canModerate(admin: AdminUser) {
  return ["SUPER_ADMIN", "ADMIN", "SUPPORT_AGENT"].includes(admin.adminRole || "ADMIN");
}

async function reply(chatId: string, message: string) {
  await sendAdminTelegramMessage({ chatId, message });
}

export async function handleAdminOps(params: {
  chatId: string;
  admin: AdminUser;
  text: string;
}): Promise<boolean> {
  const { chatId, admin, text } = params;
  const [cmd, ...rest] = text.split(/\s+/);
  const arg = rest.join(" ").trim();

  if (cmd === "/users") {
    const q = arg.slice(0, 40);
    const users = await prisma.user.findMany({
      where: q
        ? {
            OR: [
              { identifier: { contains: q, mode: "insensitive" } },
              { phone: { contains: q } },
              { firstName: { contains: q, mode: "insensitive" } },
              { lastName: { contains: q, mode: "insensitive" } },
            ],
          }
        : { role: "USER" },
      orderBy: { createdAt: "desc" },
      take: 12,
      select: {
        identifier: true,
        firstName: true,
        lastName: true,
        credits: true,
        isBlocked: true,
        role: true,
      },
    });
    if (!users.length) {
      await reply(chatId, "Aucun compte.");
      return true;
    }
    const lines = users.map(
      (u) =>
        `<code>${escapeHtml(u.identifier)}</code> ${escapeHtml(u.firstName)} ${escapeHtml(u.lastName)} — ${u.credits} cr.${u.isBlocked ? " BLOQUÉ" : ""} [${u.role}]`
    );
    await reply(chatId, `<b>Comptes</b>\n${lines.join("\n")}`);
    return true;
  }

  if (cmd === "/user") {
    const id = rest[0]?.toUpperCase();
    if (!id) {
      await reply(chatId, "Usage : /user ARC0000001");
      return true;
    }
    const user = await prisma.user.findUnique({ where: { identifier: id } });
    if (!user) {
      await reply(chatId, "Introuvable.");
      return true;
    }
    const [pending, docs] = await Promise.all([
      prisma.recharge.count({ where: { userId: user.id, status: "PENDING" } }),
      prisma.generatedDocument.count({ where: { userId: user.id } }),
    ]);
    await reply(
      chatId,
      [
        `<b>${escapeHtml(user.identifier)}</b>`,
        `${escapeHtml(user.firstName)} ${escapeHtml(user.lastName)}`,
        `Tél : <code>${escapeHtml(user.phone)}</code>`,
        `Rôle : ${escapeHtml(user.role)} ${escapeHtml(user.adminRole || "")}`,
        `Solde : <b>${user.credits}</b> cr. (rechargé ${user.totalRecharged} / dépensé ${user.totalSpent})`,
        `Bloqué : ${user.isBlocked ? "oui" : "non"}`,
        `Telegram : ${user.telegramChatId ? "lié" : "non"}`,
        `Recharges en attente : ${pending}`,
        `PDF : ${docs}`,
      ].join("\n")
    );
    return true;
  }

  if (cmd === "/bloquer" || cmd === "/debloquer") {
    if (!canModerate(admin)) {
      await reply(chatId, "Permission refusée.");
      return true;
    }
    const id = rest[0]?.toUpperCase();
    if (!id) {
      await reply(chatId, `Usage : ${cmd} ARC0000001`);
      return true;
    }
    const user = await prisma.user.findUnique({ where: { identifier: id } });
    if (!user || user.role === "ADMIN") {
      await reply(chatId, "Compte client introuvable (les admins ne se bloquent pas ici).");
      return true;
    }
    const block = cmd === "/bloquer";
    await prisma.user.update({ where: { id: user.id }, data: { isBlocked: block } });
    await prisma.auditLog.create({
      data: {
        userId: admin.id,
        action: block ? "ADMIN_BOT_BLOCK" : "ADMIN_BOT_UNBLOCK",
        entity: "User",
        entityId: user.id,
        details: { identifier: id },
      },
    });
    await reply(chatId, block ? `Compte ${escapeHtml(id)} bloqué.` : `Compte ${escapeHtml(id)} débloqué.`);
    return true;
  }

  if (cmd === "/credit" || cmd === "/debit") {
    if (!canFinance(admin)) {
      await reply(chatId, "Permission finances refusée.");
      return true;
    }
    const id = rest[0]?.toUpperCase();
    const amount = Number(rest[1]);
    const reason = rest.slice(2).join(" ").trim();
    if (!id || !Number.isInteger(amount) || amount <= 0 || reason.length < 3) {
      await reply(chatId, `Usage : ${cmd} ARC0000001 100 motif`);
      return true;
    }
    if (amount > 500000) {
      await reply(chatId, "Plafond 500 000 crédits par commande.");
      return true;
    }
    const target = await prisma.user.findUnique({ where: { identifier: id } });
    if (!target) {
      await reply(chatId, "Compte introuvable.");
      return true;
    }
    try {
      const updated = await adminAdjustCredits(
        admin.id,
        target.id,
        amount,
        cmd === "/credit" ? "CREDIT" : "DEBIT",
        `Bot admin : ${reason}`
      );
      await reply(chatId, `OK. Nouveau solde ${escapeHtml(id)} : <b>${updated.credits}</b> crédits.`);
    } catch (error) {
      await reply(chatId, `Erreur : ${escapeHtml(error instanceof Error ? error.message : "échec")}`);
    }
    return true;
  }

  if (cmd === "/templates") {
    const rows = await prisma.template.findMany({
      where: { isPublished: true },
      orderBy: { name: "asc" },
      take: 30,
      select: { name: true, slug: true, temporaryPrice: true, pack2Price: true, permanentPrice: true, isVisible: true },
    });
    if (!rows.length) {
      await reply(chatId, "Aucun template publié.");
      return true;
    }
    const lines = rows.map(
      (t) =>
        `${escapeHtml(t.name)} <code>${escapeHtml(t.slug)}</code> ${t.temporaryPrice}/${t.pack2Price ?? "-"}/${t.permanentPrice}${t.isVisible ? "" : " (masqué)"}`
    );
    await reply(chatId, `<b>Templates</b>\n${lines.join("\n")}`);
    return true;
  }

  if (cmd === "/health") {
    const base = process.env.NEXTAUTH_URL || "https://les-archives.vercel.app";
    try {
      const res = await fetch(`${base.replace(/\/$/, "")}/api/health`, { cache: "no-store" });
      const body = await res.text();
      await reply(chatId, `<b>Health ${res.status}</b>\n<pre>${escapeHtml(body.slice(0, 500))}</pre>`);
    } catch (error) {
      await reply(chatId, `Health injoignable : ${escapeHtml(error instanceof Error ? error.message : "?")}`);
    }
    return true;
  }

  if (cmd === "/db") {
    const sub = (rest[0] || "ping").toLowerCase();
    if (sub === "ping") {
      const started = Date.now();
      await prisma.$queryRaw`SELECT 1`;
      await reply(chatId, `DB OK (${Date.now() - started} ms).`);
      return true;
    }
    if (sub === "counts") {
      const [users, admins, pending, docs, templates, open] = await Promise.all([
        prisma.user.count({ where: { role: "USER" } }),
        prisma.user.count({ where: { role: "ADMIN" } }),
        prisma.recharge.count({ where: { status: "PENDING" } }),
        prisma.generatedDocument.count(),
        prisma.template.count({ where: { isPublished: true } }),
        prisma.assistanceRequest.count({ where: { status: { in: ["OPEN", "IN_PROGRESS", "WAITING"] } } }),
      ]);
      await reply(
        chatId,
        `<b>Base</b>\nUsers ${users}\nAdmins ${admins}\nRecharges pending ${pending}\nPDF ${docs}\nTemplates publiés ${templates}\nTickets ouverts ${open}`
      );
      return true;
    }
    if (sub === "user") {
      const id = rest[1]?.toUpperCase();
      if (!id) {
        await reply(chatId, "Usage : /db user ARC0000001");
        return true;
      }
      return handleAdminOps({ chatId, admin, text: `/user ${id}` });
    }
    await reply(chatId, "Usage : /db ping | /db counts | /db user ID\nPas de SQL libre (sécurité).");
    return true;
  }

  if (cmd === "/deploy") {
    const base = (process.env.NEXTAUTH_URL || "https://les-archives.vercel.app").replace(/\/$/, "");
    let health = "injoignable";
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
    if (token && rest[0] === "list") {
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
    } else if (token && rest[0] === "redeploy") {
      if (admin.adminRole && admin.adminRole !== "SUPER_ADMIN" && admin.adminRole !== "ADMIN") {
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
          gitSource: { type: "github", org: "mdavo5270-create", repo: "LES-ARCHIVES", ref: "main" },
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

  return false;
}
