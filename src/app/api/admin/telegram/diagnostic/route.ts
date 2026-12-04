import { NextRequest, NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ensureWebhookSecret, getTelegramConfig, getWebhookSecret } from "@/lib/telegram";

async function tg(token: string, method: string, body?: Record<string, unknown>) {
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
      cache: "no-store",
    });
    return (await res.json().catch(() => ({ ok: false, description: `HTTP ${res.status}` }))) as {
      ok: boolean;
      result?: Record<string, unknown>;
      description?: string;
    };
  } catch (e) {
    return { ok: false, description: e instanceof Error ? e.message : "Réseau indisponible" };
  }
}

function siteOrigin(req: NextRequest): string {
  const env = process.env.NEXTAUTH_URL;
  if (env && /^https:\/\//.test(env) && !/localhost|127\.0\.0\.1/.test(env)) return env.replace(/\/$/, "");
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || "";
  const proto = req.headers.get("x-forwarded-proto") || "https";
  return `${proto}://${host}`;
}

/** GET : diagnostic complet du bot (réception des commandes + envoi des notifications). */
export async function GET() {
  const admin = await requireAdminPermission("communication.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const cfg = await getTelegramConfig();
  const checks: { name: string; ok: boolean; detail: string }[] = [];

  checks.push({
    name: "Bot activé dans l'administration",
    ok: cfg.enabled && Boolean(cfg.botToken),
    detail: cfg.botToken ? (cfg.enabled ? "Oui" : "Le bot est désactivé (interrupteur)") : "Aucun token configuré",
  });

  let webhookUrl = "";
  if (cfg.botToken) {
    const me = await tg(cfg.botToken, "getMe");
    checks.push({
      name: "Token valide (getMe)",
      ok: me.ok,
      detail: me.ok ? `@${String(me.result?.username)}` : `Refusé par Telegram : ${me.description}`,
    });

    const wh = await tg(cfg.botToken, "getWebhookInfo");
    const r = (wh.result ?? {}) as Record<string, unknown>;
    webhookUrl = String(r.url || "");
    const lastErr = r.last_error_message ? String(r.last_error_message) : "";
    const pending = Number(r.pending_update_count || 0);
    checks.push({
      name: "Mode de réception des commandes",
      ok: true,
      detail: webhookUrl
        ? `Webhook actif : ${webhookUrl}`
        : "Pas de webhook : réception par polling (le serveur doit tourner en continu)",
    });
    if (webhookUrl) {
      checks.push({
        name: "Livraison du webhook",
        ok: !lastErr,
        detail: lastErr
          ? `Dernière erreur Telegram : ${lastErr} (${pending} message(s) en attente)`
          : `Aucune erreur (${pending} en attente)`,
      });
    }
  }

  const sec = await getWebhookSecret();
  checks.push({
    name: "Secret du webhook côté serveur",
    ok: sec.source !== "none",
    detail:
      sec.source === "none"
        ? "Aucun secret : le serveur REFUSE tous les messages du webhook (c'est la cause la plus probable si les commandes ne répondent plus)"
        : `Défini (${sec.source === "env" ? "variable d'environnement" : "base de données"})`,
  });

  const cols = await prisma
    .$queryRaw<{ column_name: string }[]>`SELECT column_name FROM information_schema.columns WHERE table_name = 'User' AND column_name IN ('tokenVersion','lastTotpStep')`
    .catch(() => null);
  checks.push({
    name: "Base de données à jour (colonnes tokenVersion, lastTotpStep)",
    ok: Array.isArray(cols) && cols.length === 2,
    detail:
      Array.isArray(cols) && cols.length === 2
        ? "Oui"
        : "NON : exécutez « npx prisma db push » — sans cela toute requête sur les utilisateurs (donc les commandes du bot) échoue",
  });

  checks.push({
    name: "Polling interne",
    ok: process.env.TELEGRAM_POLLER !== "off",
    detail:
      process.env.TELEGRAM_POLLER === "off"
        ? "Désactivé (TELEGRAM_POLLER=off) : le webhook est alors indispensable"
        : "Autorisé (il ne tourne que si aucun webhook n'est actif)",
  });

  const [failed, linked] = await Promise.all([
    prisma.telegramLog.findMany({
      where: { status: { in: ["FAILED", "SKIPPED"] } },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { createdAt: true, error: true },
    }),
    prisma.user.count({ where: { telegramChatId: { not: null } } }),
  ]);
  checks.push({
    name: "Envois récents en échec",
    ok: failed.length === 0,
    detail: failed.length
      ? failed.map((f) => `${f.createdAt.toISOString().slice(0, 16)} : ${f.error}`).join(" | ")
      : "Aucun",
  });
  checks.push({ name: "Comptes liés à Telegram", ok: linked > 0, detail: String(linked) });

  return NextResponse.json({ checks, webhookUrl });
}

/** POST : réparation. SET_WEBHOOK (avec secret) ou USE_POLLING (supprime le webhook). */
export async function POST(req: NextRequest) {
  const admin = await requireAdminPermission("communication.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const { action } = await req.json().catch(() => ({ action: "" }));
  const cfg = await getTelegramConfig();
  if (!cfg.botToken) return NextResponse.json({ error: "Token du bot absent" }, { status: 400 });

  if (action === "SET_WEBHOOK") {
    const secret = await ensureWebhookSecret();
    const url = `${siteOrigin(req)}/api/telegram/webhook`;
    const res = await tg(cfg.botToken, "setWebhook", {
      url,
      secret_token: secret,
      allowed_updates: ["message", "callback_query"],
      drop_pending_updates: false,
    });
    await prisma.auditLog.create({
      data: {
        userId: admin.id,
        action: "TELEGRAM_WEBHOOK_SET",
        entity: "Setting",
        details: { url, ok: res.ok },
      },
    });
    if (!res.ok) return NextResponse.json({ error: res.description || "Échec setWebhook" }, { status: 502 });
    return NextResponse.json({ success: true, url });
  }

  if (action === "USE_POLLING") {
    const res = await tg(cfg.botToken, "deleteWebhook", { drop_pending_updates: false });
    await prisma.auditLog.create({
      data: { userId: admin.id, action: "TELEGRAM_WEBHOOK_REMOVED", entity: "Setting", details: { ok: res.ok } },
    });
    if (!res.ok) return NextResponse.json({ error: res.description || "Échec deleteWebhook" }, { status: 502 });
    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ error: "Action inconnue" }, { status: 400 });
}
