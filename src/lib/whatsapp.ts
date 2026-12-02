/**
 * WhatsApp Business Cloud API (Meta).
 * Les secrets restent côté serveur. Aucun mot de passe n'est envoyé.
 */

export type WhatsAppConfig = {
  token: string;
  phoneNumberId: string;
  verifyToken: string;
  graphVersion: string;
  wabaId: string;
  templates: {
    welcome: string;
    recharge: string;
    purchase: string;
  };
};

export function getWhatsAppConfig(): WhatsAppConfig {
  return {
    token: process.env.WHATSAPP_TOKEN?.trim() || "",
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || "",
    verifyToken: process.env.WHATSAPP_VERIFY_TOKEN?.trim() || "",
    graphVersion: process.env.WHATSAPP_GRAPH_VERSION?.trim() || "v21.0",
    wabaId: process.env.WHATSAPP_WABA_ID?.trim() || "",
    templates: {
      welcome: process.env.WHATSAPP_TEMPLATE_WELCOME?.trim() || "",
      recharge: process.env.WHATSAPP_TEMPLATE_RECHARGE?.trim() || "",
      purchase: process.env.WHATSAPP_TEMPLATE_PURCHASE?.trim() || "",
    },
  };
}

export function whatsAppStatus() {
  const cfg = getWhatsAppConfig();
  const missing: string[] = [];
  if (!cfg.token) missing.push("WHATSAPP_TOKEN");
  if (!cfg.phoneNumberId) missing.push("WHATSAPP_PHONE_NUMBER_ID");
  if (!cfg.verifyToken) missing.push("WHATSAPP_VERIFY_TOKEN");
  return {
    ready: missing.length === 0,
    missing,
    graphVersion: cfg.graphVersion,
    phoneNumberId: cfg.phoneNumberId ? mask(cfg.phoneNumberId) : null,
    wabaId: cfg.wabaId ? mask(cfg.wabaId) : null,
    templates: {
      welcome: Boolean(cfg.templates.welcome),
      recharge: Boolean(cfg.templates.recharge),
      purchase: Boolean(cfg.templates.purchase),
    },
    webhookPath: "/api/webhooks/whatsapp",
  };
}

function mask(value: string) {
  if (value.length <= 4) return "****";
  return `${"*".repeat(Math.max(0, value.length - 4))}${value.slice(-4)}`;
}

export function normalizePhone(phone: string) {
  return phone.replace(/\D/g, "");
}

type SendResult = { ok: boolean; mocked: boolean; error?: string };

async function graphSend(body: Record<string, unknown>): Promise<SendResult> {
  const cfg = getWhatsAppConfig();
  if (!cfg.token || !cfg.phoneNumberId) {
    console.log("[WhatsApp] non configuré, message non envoyé", body);
    return { ok: false, mocked: true, error: "API non configurée" };
  }

  const url = `https://graph.facebook.com/${cfg.graphVersion}/${cfg.phoneNumberId}/messages`;
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        ...body,
      }),
    });
    if (!response.ok) {
      const error = await response.text();
      console.error("[WhatsApp]", response.status, error);
      return { ok: false, mocked: false, error };
    }
    return { ok: true, mocked: false };
  } catch (error) {
    console.error("[WhatsApp]", error);
    return { ok: false, mocked: false, error: "Réseau indisponible" };
  }
}

/** Texte libre : uniquement dans la fenêtre de 24 h ouverte par l'utilisateur. */
export async function sendWhatsAppText(to: string, body: string) {
  return graphSend({
    to: normalizePhone(to),
    type: "text",
    text: { body, preview_url: false },
  });
}

/**
 * Message modèle approuvé par Meta (hors fenêtre de 24 h).
 * Les paramètres sont des textes, dans l'ordre du corps du modèle.
 */
export async function sendWhatsAppTemplate(
  to: string,
  templateName: string,
  parameters: string[],
  language = "fr"
) {
  return graphSend({
    to: normalizePhone(to),
    type: "template",
    template: {
      name: templateName,
      language: { code: language },
      components: parameters.length
        ? [
            {
              type: "body",
              parameters: parameters.map((text) => ({ type: "text", text })),
            },
          ]
        : [],
    },
  });
}

async function notify(
  phone: string,
  templateName: string,
  parameters: string[],
  fallback: string
) {
  if (templateName) {
    return sendWhatsAppTemplate(phone, templateName, parameters);
  }
  return sendWhatsAppText(phone, fallback);
}

export async function notifyAccountCreated(
  phone: string,
  identifier: string,
  firstName: string
) {
  const cfg = getWhatsAppConfig();
  return notify(
    phone,
    cfg.templates.welcome,
    [firstName, identifier],
    `Bienvenue sur LES ARCHIVES, ${firstName}. Votre compte est créé. Identifiant : ${identifier}. Conservez aussi le mot de passe affiché sur le site. Il n'est pas envoyé ici.`
  );
}

export async function notifyRecharge(
  phone: string,
  amountFcfa: number,
  credits: number,
  newBalance: number
) {
  const cfg = getWhatsAppConfig();
  const amount = amountFcfa.toLocaleString("fr-FR");
  return notify(
    phone,
    cfg.templates.recharge,
    [amount, String(credits), String(newBalance)],
    `Votre portefeuille LES ARCHIVES est crédité. Montant : ${amount} FCFA. Crédits ajoutés : ${credits}. Nouveau solde : ${newBalance} crédits.`
  );
}

export async function notifyPurchase(
  phone: string,
  templateName: string,
  type: "TEMPORARY" | "PERMANENT"
) {
  const cfg = getWhatsAppConfig();
  const kind = type === "TEMPORARY" ? "24 heures" : "définitif";
  return notify(
    phone,
    cfg.templates.purchase,
    [templateName, kind],
    type === "TEMPORARY"
      ? `Achat confirmé. Accès à « ${templateName} » pendant 24 heures.`
      : `Achat définitif confirmé pour « ${templateName} ».`
  );
}
