import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import {
  answerCallbackQuery,
  deleteTelegramMessage,
  downloadTelegramFile,
  getTelegramConfig,
  linkTelegramChat,
  sendTelegramDocument,
  sendTelegramMessage,
} from "./telegram";
import {
  generatePassword,
  generateUniqueIdentifier,
  hashPassword,
  isStrongEnoughPassword,
  revokeUserSessions,
  verifyPassword,
} from "./auth";
import { escapeHtml } from "./html";
import { rateLimit } from "./rate-limit";
import { PROOF_EXT, sniffProofType } from "./upload-check";
import { consumeTemplateGenerationQuota, hasAccessToTemplate, purchaseTemplate } from "./credits";
import { generateDocumentPdf, type DocumentClause } from "./pdf-generator";
import { readPrivateFile, savePrivateFile, savePrivateFileAtKey } from "./storage";
import {
  getAllowCustomRecharge,
  getFcfaPerCredit,
  getPaymentInstructions,
} from "./settings";
import { createNotification, notifyAdminsTelegram } from "./notifications";
import { notifyPaymentRequest } from "./telegram-admin";
import {
  PREF_KEYS,
  PREF_LABELS,
  getTelegramPrefs,
  isPrefKey,
  setAllTelegramPrefs,
  toggleTelegramPref,
} from "./telegram-prefs";
import { normalizePhone } from "./utils";
import { paymentReferenceKey } from "./payment-reference";
import type { TemplateField, TemplateLayout } from "@/types";

export interface TelegramUpdate {
  update_id: number;
  message?: {
    message_id?: number;
    chat?: { id?: number | string };
    text?: string;
    caption?: string;
    contact?: { phone_number?: string; user_id?: number };
    photo?: Array<{ file_id: string; file_size?: number }>;
    document?: { file_id: string; file_name?: string; mime_type?: string };
    from?: { id?: number; first_name?: string; username?: string };
  };
  callback_query?: {
    id: string;
    data?: string;
    from?: { id?: number; first_name?: string; username?: string };
    message?: { chat?: { id?: number | string } };
  };
}

interface BotState {
  step:
    | "LOGIN_ID"
    | "LOGIN_PASS"
    | "CHANGE_PASS_OLD"
    | "CHANGE_PASS_NEW"
    | "REG_LASTNAME"
    | "REG_FIRSTNAME"
    | "REG_PHONE"
    | "SEARCH_QUERY"
    | "RECHARGE_CUSTOM_AMOUNT"
    | "RECHARGE_PROOF"
    | "FILL_FIELD"
    | "FILL_CLAUSE_TITLE"
    | "FILL_CLAUSE_CONTENT"
    | "SUPPORT_MSG";
  data: Record<string, unknown>;
}

const stateKey = (chatId: string) => `tg_state:${chatId}`;

async function getState(chatId: string): Promise<BotState | null> {
  const row = await prisma.setting.findUnique({ where: { key: stateKey(chatId) } });
  if (!row) return null;
  const v = row.value as unknown as BotState & { expiresAt?: number };
  // Les conversations abandonnées expirent (1 h) : plus de données personnelles conservées indéfiniment.
  if (typeof v.expiresAt === "number" && v.expiresAt < Date.now()) return null;
  return v;
}

async function setState(chatId: string, state: BotState | null) {
  if (!state) {
    await prisma.setting.deleteMany({ where: { key: stateKey(chatId) } });
    return;
  }
  await prisma.setting.upsert({
    where: { key: stateKey(chatId) },
    update: { value: { ...state, expiresAt: Date.now() + 60 * 60 * 1000 } as unknown as Prisma.InputJsonValue },
    create: {
      key: stateKey(chatId),
      value: { ...state, expiresAt: Date.now() + 60 * 60 * 1000 } as unknown as Prisma.InputJsonValue,
    },
  });
}

function mainMenuMarkup() {
  return {
    inline_keyboard: [
      [
        { text: "💼 Mon compte & Solde", callback_data: "menu:wallet" },
        { text: "💳 Recharger", callback_data: "menu:recharge" },
      ],
      [
        { text: "📄 Catalogue", callback_data: "menu:cats" },
        { text: "🔍 Rechercher", callback_data: "menu:search" },
      ],
      [
        { text: "📚 Mes templates", callback_data: "menu:mytpls" },
        { text: "⭐ Favoris", callback_data: "menu:favs" },
      ],
      [
        { text: "🗂️ Mes documents PDF", callback_data: "menu:mydocs" },
        { text: "🆘 Support", callback_data: "menu:support" },
      ],
      [{ text: "🔔 Notifications", callback_data: "menu:notifs" }],
    ],
  };
}

async function sendNotifMenu(chatId: string, userId: string) {
  const prefs = await getTelegramPrefs(userId);
  const rows = PREF_KEYS.map((k) => [
    {
      text: `${prefs[k] ? "✅" : "⬜"} ${PREF_LABELS[k]}`,
      callback_data: `notif:${k}`,
    },
  ]);
  rows.push([
    { text: "Tout activer", callback_data: "notif:allon" },
    { text: "Tout couper", callback_data: "notif:alloff" },
  ]);
  rows.push([{ text: "⬅️ Menu principal", callback_data: "menu:home" }]);
  await sendTelegramMessage({
    chatId,
    userId,
    message:
      "<b>Notifications du bot</b>\nChoisissez ce que vous voulez recevoir. Les messages de sécurité (blocage, mot de passe) passent toujours.",
    replyMarkup: { inline_keyboard: rows },
  });
}

function unlinkedMenuMarkup() {
  return {
    inline_keyboard: [
      [{ text: "🔑 Se connecter (ID + Mot de passe)", callback_data: "auth:login" }],
      [{ text: "📝 Créer mon compte", callback_data: "auth:register" }],
      [{ text: "📄 Voir le catalogue", callback_data: "menu:cats" }],
      [{ text: "🆘 Récupérer mon compte / Support", callback_data: "menu:support" }],
    ],
  };
}

async function sendMainMenu(chatId: string, userId?: string) {
  const user = userId
    ? await prisma.user.findUnique({ where: { id: userId } })
    : await prisma.user.findFirst({ where: { telegramChatId: chatId } });

  if (!user) {
    await sendTelegramMessage({
      chatId,
      message:
        "<b>Bienvenue sur LES ARCHIVES</b>\n\nConnectez-vous avec votre identifiant et mot de passe, créez un nouveau compte, ou associez par numéro de téléphone :",
      replyMarkup: unlinkedMenuMarkup(),
    });
    return;
  }

  if (user.isBlocked) {
    await sendTelegramMessage({
      chatId,
      userId: user.id,
      message:
        "⛔ <b>Compte bloqué</b>\nVotre compte LES ARCHIVES est actuellement bloqué par l'administration. Contactez le support.",
      replyMarkup: {
        inline_keyboard: [[{ text: "🆘 Contacter le support", callback_data: "menu:support" }]],
      },
    });
    return;
  }

  await sendTelegramMessage({
    chatId,
    userId: user.id,
    message: `<b>LES ARCHIVES — Menu principal</b>\nCompte : <code>${escapeHtml(user.identifier)}</code> (${escapeHtml(user.firstName)} ${escapeHtml(user.lastName)})\nSolde disponible : <b>${user.credits} crédits</b>\n\nQue souhaitez-vous faire ?`,
    replyMarkup: mainMenuMarkup(),
  });
}

async function showWallet(chatId: string, userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return;
  await sendTelegramMessage({
    chatId,
    userId: user.id,
    message: `<b>💼 MON COMPTE & PORTEFEUILLE</b>\nIdentifiant : <code>${user.identifier}</code>\nNom : ${escapeHtml(user.lastName)} ${escapeHtml(user.firstName)}\nTéléphone : ${escapeHtml(user.phone)}\nSolde disponible : <b>${user.credits} crédits</b>\nTotal rechargé : ${user.totalRecharged} crédits\nTotal dépensé : ${user.totalSpent} crédits`,
    replyMarkup: {
      inline_keyboard: [
        [{ text: "💳 Recharger mon portefeuille", callback_data: "menu:recharge" }],
        [{ text: "📜 Historique des transactions", callback_data: "menu:history" }],
        [{ text: "🔒 Changer mon mot de passe", callback_data: "auth:changepass" }],
        [{ text: "🚪 Se déconnecter de Telegram", callback_data: "auth:logout" }],
        [{ text: "⬅️ Menu principal", callback_data: "menu:home" }],
      ],
    },
  });
}

async function showHistory(chatId: string, userId: string) {
  const txs = await prisma.transaction.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 8,
  });

  const lines =
    txs.length === 0
      ? "Aucune opération enregistrée."
      : txs
          .map(
            (t) =>
              `• ${t.amount > 0 ? `+${t.amount}` : t.amount} cr. (Solde: ${
                t.balanceAfter
              }) — ${t.description}`
          )
          .join("\n");

  await sendTelegramMessage({
    chatId,
    userId,
    message: `<b>📜 HISTORIQUE RÉCENT</b>\n\n${lines}`,
    replyMarkup: {
      inline_keyboard: [[{ text: "⬅️ Menu principal", callback_data: "menu:home" }]],
    },
  });
}

async function showFavorites(chatId: string, userId: string) {
  const favs = await prisma.favorite.findMany({
    where: { userId },
    include: { template: true },
    orderBy: { createdAt: "desc" },
    take: 15,
  });

  const visible = favs.filter((f) => f.template.isPublished && f.template.isVisible);
  const rows = visible.map((f) => [
    {
      text: `⭐ ${f.template.name} (${f.template.temporaryPrice}/${f.template.permanentPrice} cr.)`,
      callback_data: `tpl:${f.template.id}`,
    },
  ]);
  rows.push([{ text: "⬅️ Menu principal", callback_data: "menu:home" }]);

  await sendTelegramMessage({
    chatId,
    userId,
    message:
      visible.length === 0
        ? "Vous n'avez aucun favori pour le moment."
        : "<b>⭐ MES TEMPLATES FAVORIS</b>",
    replyMarkup: { inline_keyboard: rows },
  });
}

async function showRechargePackages(chatId: string, userId: string) {
  const [packages, allowCustom] = await Promise.all([
    prisma.creditPackage.findMany({
      where: { isActive: true },
      orderBy: { order: "asc" },
    }),
    getAllowCustomRecharge(),
  ]);

  const rows: Array<Array<{ text: string; callback_data: string }>> = packages.map(
    (p) => [
      {
        text: `${p.amountFcfa.toLocaleString("fr-FR")} FCFA → ${p.credits} crédits`,
        callback_data: `pkg:${p.id}`,
      },
    ]
  );

  if (allowCustom) {
    rows.push([{ text: "✏️ Autre montant en FCFA", callback_data: "pkg:custom" }]);
  }
  rows.push([{ text: "⬅️ Menu principal", callback_data: "menu:home" }]);

  await sendTelegramMessage({
    chatId,
    userId,
    message:
      "<b>💳 RECHARGER MON PORTEFEUILLE</b>\nChoisissez le pack de crédits à acheter :",
    replyMarkup: { inline_keyboard: rows },
  });
}

async function startPackageRecharge(
  chatId: string,
  userId: string,
  amountFcfa: number,
  credits: number
) {
  const instr = await getPaymentInstructions();
  await setState(chatId, {
    step: "RECHARGE_PROOF",
    data: { amountFcfa, credits },
  });

  await sendTelegramMessage({
    chatId,
    userId,
    message: `<b>Instructions de paiement (${amountFcfa.toLocaleString("fr-FR")} FCFA → ${credits} crédits)</b>\n\n• Moyen : <b>${instr.provider}</b>\n• Numéro : <code>${instr.accountNumber}</code> (${instr.accountName})\n• ${instr.instructions}\n\n<b>Étape suivante :</b> Envoyez ici votre <b>référence de transaction</b> (texte) OU envoyez directement la <b>photo / PDF de votre preuve de paiement</b>.\n<i>(Tapez /annuler pour annuler)</i>`,
  });
}

async function showCategories(chatId: string, userId?: string) {
  const categories = await prisma.category.findMany({
    where: { isActive: true },
    orderBy: { order: "asc" },
  });

  const rows = categories.map((c) => [
    {
      text: `${c.icon ? `${c.icon} ` : ""}${c.name}`,
      callback_data: `cat:${c.id}`,
    },
  ]);
  rows.push([{ text: "🔍 Rechercher un document", callback_data: "menu:search" }]);
  rows.push([{ text: "⬅️ Menu principal", callback_data: "menu:home" }]);

  await sendTelegramMessage({
    chatId,
    userId,
    message: "<b>📄 CATALOGUE — Choisissez une catégorie :</b>",
    replyMarkup: { inline_keyboard: rows },
  });
}

async function showCategoryTemplates(
  chatId: string,
  categoryId: string,
  userId?: string
) {
  const [category, templates] = await Promise.all([
    prisma.category.findUnique({ where: { id: categoryId } }),
    prisma.template.findMany({
      where: { categoryId, isPublished: true, isVisible: true },
      orderBy: [{ order: "asc" }, { name: "asc" }],
    }),
  ]);

  const rows = templates.map((t) => [
    {
      text: `${t.name} (${t.temporaryPrice} / ${t.permanentPrice} cr.)`,
      callback_data: `tpl:${t.id}`,
    },
  ]);
  rows.push([{ text: "⬅️ Catégories", callback_data: "menu:cats" }]);

  await sendTelegramMessage({
    chatId,
    userId,
    message: `<b>${category?.name || "Templates"}</b>\nSélectionnez un modèle :`,
    replyMarkup: { inline_keyboard: rows },
  });
}

async function showTemplateDetail(
  chatId: string,
  templateId: string,
  userId?: string
) {
  const template = await prisma.template.findFirst({
    where: { id: templateId, isPublished: true, isVisible: true },
    include: { category: true },
  });
  if (!template) {
    await sendTelegramMessage({ chatId, message: "Template introuvable." });
    return;
  }

  const [access, fav] = userId
    ? await Promise.all([
        hasAccessToTemplate(userId, template.id),
        prisma.favorite.findUnique({
          where: { userId_templateId: { userId, templateId: template.id } },
        }),
      ])
    : [{ hasAccess: false }, null];

  const buttons: Array<Array<{ text: string; callback_data: string }>> = [];
  if (access.hasAccess) {
    buttons.push([
      { text: "✏️ Remplir & Générer le PDF", callback_data: `fill:${template.id}` },
    ]);
  }
  if (userId && (!access.hasAccess || access.purchase?.type === "TEMPORARY")) {
    if (!access.hasAccess) {
      buttons.push([
        {
          text: template.temporaryMaxGenerations
            ? `🎫 Pack ${template.temporaryMaxGenerations} générations — ${template.temporaryPrice} cr.`
            : `⏱️ Acheter 24h — ${template.temporaryPrice} cr.`,
          callback_data: `buy_t:${template.id}`,
        },
      ]);
      if (template.pack2Price && template.pack2MaxGenerations) {
        buttons.push([
          {
            text: `🎟️ Pack ${template.pack2MaxGenerations} générations — ${template.pack2Price} cr.`,
            callback_data: `buy_p2:${template.id}`,
          },
        ]);
      }
    }
    buttons.push([
      {
        text: `♾️ Acheter définitif — ${template.permanentPrice} cr.`,
        callback_data: `buy_p:${template.id}`,
      },
    ]);
  }
  if (userId) {
    buttons.push([
      {
        text: fav ? "💔 Retirer des favoris" : "⭐ Ajouter aux favoris",
        callback_data: `fav:${template.id}`,
      },
    ]);
  } else {
    buttons.push([
      { text: "🔑 Se connecter", callback_data: "auth:login" },
      { text: "📝 Créer un compte", callback_data: "auth:register" },
    ]);
  }
  buttons.push([
    { text: "⬅️ Retour", callback_data: `cat:${template.categoryId}` },
    { text: "🏠 Menu", callback_data: "menu:home" },
  ]);

  const accessText = access.hasAccess
    ? access.purchase?.type === "PERMANENT"
      ? "\n✅ <b>Vous possédez un accès définitif.</b>"
      : access.purchase?.maxGenerations !== null && access.purchase?.maxGenerations !== undefined
      ? `\n✅ <b>Pack actif :</b> ${
          access.purchase.maxGenerations - access.purchase.usedGenerations
        }/${access.purchase.maxGenerations} génération(s) restante(s)`
      : `\n✅ <b>Accès temporaire actif</b> jusqu'au ${new Date(
          access.purchase!.expiresAt!
        ).toLocaleString("fr-FR")}`
    : "";

  const tempOfferLine = template.temporaryMaxGenerations
    ? `• Pack ${template.temporaryMaxGenerations} générations : <b>${template.temporaryPrice} crédits</b>`
    : `• Accès 24h : <b>${template.temporaryPrice} crédits</b>`;
  const pack2OfferLine =
    template.pack2Price && template.pack2MaxGenerations
      ? `\n• Pack ${template.pack2MaxGenerations} générations : <b>${template.pack2Price} crédits</b>`
      : "";

  await sendTelegramMessage({
    chatId,
    userId,
    message: `<b>${template.name}</b> (${template.category.name})\n\n${
      template.description || ""
    }\n\n${tempOfferLine}${pack2OfferLine}\n• Achat définitif : <b>${template.permanentPrice} crédits</b>${accessText}`,
    replyMarkup: { inline_keyboard: buttons },
  });
}

async function showMyTemplates(chatId: string, userId: string) {
  const now = new Date();
  const rawPurchases = await prisma.purchase.findMany({
    where: {
      userId,
      isActive: true,
    },
    include: { template: { select: { id: true, name: true, isPublished: true } } },
    orderBy: { createdAt: "desc" },
  });
  const purchases = rawPurchases.filter(
    (p) =>
      p.type === "PERMANENT" ||
      (p.maxGenerations !== null
        ? p.usedGenerations < p.maxGenerations
        : Boolean(p.expiresAt && p.expiresAt > now))
  );

  if (purchases.length === 0) {
    await sendTelegramMessage({
      chatId,
      userId,
      message: "Vous n'avez aucun template actif pour le moment.",
      replyMarkup: {
        inline_keyboard: [
          [{ text: "📄 Explorer le catalogue", callback_data: "menu:cats" }],
          [{ text: "⬅️ Menu principal", callback_data: "menu:home" }],
        ],
      },
    });
    return;
  }

  const rows = purchases
    .filter((p) => p.template.isPublished)
    .map((p) => {
      const label =
        p.type === "PERMANENT"
          ? "Définitif"
          : p.maxGenerations !== null
          ? `${p.maxGenerations - p.usedGenerations}/${p.maxGenerations} rest.`
          : "24h";
      return [
        {
          text: `✏️ ${p.template.name} (${label})`,
          callback_data: `fill:${p.template.id}`,
        },
      ];
    });
  rows.push([{ text: "⬅️ Menu principal", callback_data: "menu:home" }]);

  await sendTelegramMessage({
    chatId,
    userId,
    message: "<b>📚 MES TEMPLATES ACTIFS</b>\nChoisissez un template pour générer un PDF :",
    replyMarkup: { inline_keyboard: rows },
  });
}

async function showMyDocuments(chatId: string, userId: string) {
  const docs = await prisma.generatedDocument.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 10,
  });

  if (docs.length === 0) {
    await sendTelegramMessage({
      chatId,
      userId,
      message: "Aucun document généré pour le moment.",
      replyMarkup: {
        inline_keyboard: [[{ text: "⬅️ Menu principal", callback_data: "menu:home" }]],
      },
    });
    return;
  }

  const rows = docs.map((d) => [
    {
      text: `${d.status === "FLAGGED" ? "⚠️" : "📥"} ${d.title.slice(0, 36)}`,
      callback_data: `doc:${d.id}`,
    },
  ]);
  rows.push([{ text: "⬅️ Menu principal", callback_data: "menu:home" }]);

  await sendTelegramMessage({
    chatId,
    userId,
    message: "<b>🗂️ MES DOCUMENTS PDF</b>\nCliquez sur un document pour le recevoir ici :",
    replyMarkup: { inline_keyboard: rows },
  });
}

async function finalizeAndSendPdf(
  chatId: string,
  userId: string,
  templateId: string,
  values: Record<string, string>,
  clauses: DocumentClause[]
) {
  const template = await prisma.template.findUnique({ where: { id: templateId } });
  if (!template) {
    await setState(chatId, null);
    return;
  }

  await setState(chatId, null);
  await sendTelegramMessage({
    chatId,
    userId,
    message: "⏳ Génération de votre document PDF en cours...",
  });

  const allFields = (template.fields as unknown as TemplateField[]) || [];
  const layout = (template.layout as unknown as TemplateLayout | null) || null;
  const title = `${template.name} — ${new Date().toLocaleDateString("fr-FR")}`;
  const now = new Date();

  const pdfBytes = await generateDocumentPdf({
    templateName: template.name,
    originalFileKey: template.originalFileKey,
    fields: allFields,
    layout,
    fieldValues: values,
    clauses,
    documentTitle: title,
    generatedAt: now,
  });

  let quotaMsg = "";
  try {
    const quota = await consumeTemplateGenerationQuota(userId, template.id);
    if (quota.mode === "QUOTA" && quota.max) {
      quotaMsg = ` (${quota.used}/${quota.max} — ${quota.remaining} restante(s))`;
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Accès expiré";
    await sendTelegramMessage({ chatId, userId, message: `❌ ${msg}`, replyMarkup: mainMenuMarkup() });
    return;
  }

  const buffer = Buffer.from(pdfBytes);
  const pdfKey = await savePrivateFile("documents", `${template.slug}.pdf`, buffer);

  await prisma.generatedDocument.create({
    data: {
      userId,
      templateId: template.id,
      title,
      fieldValues: values,
      clauses: clauses.length > 0 ? (clauses as unknown as Prisma.InputJsonValue) : undefined,
      pdfKey,
    },
  });

  await createNotification(userId, {
    type: "DOCUMENT",
    title: "Document PDF généré",
    message: `Votre document « ${title} » est prêt dans votre bibliothèque${quotaMsg}.`,
    link: "/mon-compte/documents",
  });

  await sendTelegramDocument({
    chatId,
    userId,
    filename: `${template.slug}.pdf`,
    buffer,
    caption: `✅ ${title}${quotaMsg} — Généré sur LES ARCHIVES`,
  });

  if (quotaMsg) {
    await sendTelegramMessage({
      chatId,
      userId,
      message: `📊 <b>Statut de votre pack :</b> ${quotaMsg.replace(/^\s*\(|\)\s*$/g, "")}\n<i>Document enregistré (définitif et non modifiable).</i>`,
    });
  }

  await sendTelegramMessage({
    chatId,
    userId,
    message: "Document envoyé ! Que voulez-vous faire ensuite ?",
    replyMarkup: mainMenuMarkup(),
  });
}

async function askGenerateConfirmation(
  chatId: string,
  userId: string,
  templateId: string,
  values: Record<string, string>,
  clauses: DocumentClause[]
) {
  const [template, access] = await Promise.all([
    prisma.template.findUnique({ where: { id: templateId } }),
    hasAccessToTemplate(userId, templateId),
  ]);
  if (!template) {
    await setState(chatId, null);
    return;
  }

  await setState(chatId, {
    step: "FILL_FIELD",
    data: { templateId, fieldIndex: ((template.fields as unknown[]) || []).length, values, clauses },
  });

  const quotaInfo =
    access.purchase?.maxGenerations !== null && access.purchase?.maxGenerations !== undefined
      ? `\n📊 Générations restantes avant envoi : <b>${
          access.purchase.maxGenerations - access.purchase.usedGenerations
        }/${access.purchase.maxGenerations}</b>`
      : "";

  await sendTelegramMessage({
    chatId,
    userId,
    message: `⚠️ <b>Confirmer la génération du PDF ?</b>\nModèle : <b>${template.name}</b>${quotaInfo}\n\nUn document généré est <b>définitif et ne pourra plus être modifié</b> après création.`,
    replyMarkup: {
      inline_keyboard: [
        [{ text: "✅ Confirmer & Générer le PDF", callback_data: "fgen_ok" }],
        [{ text: "🔄 Recommencer la saisie", callback_data: `fill:${templateId}` }],
        [{ text: "❌ Annuler", callback_data: "menu:home" }],
      ],
    },
  });
}

async function promptNextTemplateField(
  chatId: string,
  userId: string,
  templateId: string,
  fieldIndex: number,
  values: Record<string, string>,
  clauses: DocumentClause[] = []
) {
  const template = await prisma.template.findUnique({ where: { id: templateId } });
  if (!template) {
    await setState(chatId, null);
    return;
  }

  const fields = (template.fields as unknown as TemplateField[]) || [];
  const layout = (template.layout as unknown as TemplateLayout | null) || null;

  if (fieldIndex >= fields.length) {
    if (layout?.allowCustomClauses !== false) {
      await setState(chatId, {
        step: "FILL_FIELD",
        data: { templateId, fieldIndex, values, clauses },
      });
      await sendTelegramMessage({
        chatId,
        userId,
        message: `Tous les champs sont complétés (${clauses.length} clause(s) ajoutée(s)). Souhaitez-vous ajouter une clause particulière avant de générer le PDF ?`,
        replyMarkup: {
          inline_keyboard: [
            [{ text: "➕ Ajouter une clause", callback_data: "fclause_add" }],
            [{ text: "✅ Générer le PDF maintenant", callback_data: "fgen" }],
          ],
        },
      });
      return;
    }

    await askGenerateConfirmation(chatId, userId, templateId, values, clauses);
    return;
  }

  const field = fields[fieldIndex];
  await setState(chatId, {
    step: "FILL_FIELD",
    data: { templateId, fieldIndex, values, clauses },
  });

  if (field.type === "table") {
    const cols =
      field.columns && field.columns.length > 0
        ? field.columns
        : [
            { key: "designation", label: "Désignation" },
            { key: "quantite", label: "Qté" },
            { key: "prix_unitaire", label: "Prix" },
            { key: "total", label: "Total" },
          ];
    const colFormat = cols.map((c) => c.label).join(" | ");
    const rows: Array<Array<{ text: string; callback_data: string }>> = [];
    if (!field.required) {
      rows.push([{ text: "⏭️ Passer ce tableau", callback_data: "fskip" }]);
    }
    rows.push([{ text: "❌ Annuler", callback_data: "menu:home" }]);

    await sendTelegramMessage({
      chatId,
      userId,
      message: `<b>${template.name}</b> (${fieldIndex + 1}/${fields.length})\nTableau : <b>${field.label}</b>\n\nEnvoyez les lignes séparées par un retour à la ligne avec « <code>|</code> » entre les colonnes :\n<code>${colFormat}</code>`,
      replyMarkup: { inline_keyboard: rows },
    });
    return;
  }

  const rows: Array<Array<{ text: string; callback_data: string }>> = [];
  if (field.type === "select" && field.options?.length) {
    for (const opt of field.options) {
      rows.push([{ text: opt, callback_data: `fsel:${opt.slice(0, 45)}` }]);
    }
  }
  if (field.defaultValue) {
    rows.push([{ text: `📌 Défaut : ${field.defaultValue.slice(0, 32)}`, callback_data: "fdef" }]);
  }
  if (!field.required) {
    rows.push([{ text: "⏭️ Passer ce champ", callback_data: "fskip" }]);
  }
  rows.push([{ text: "❌ Annuler", callback_data: "menu:home" }]);

  const hint = field.placeholder
    ? ` (ex: ${field.placeholder})`
    : field.type === "date"
    ? " (ex: 01/12/2026)"
    : "";

  await sendTelegramMessage({
    chatId,
    userId,
    message: `<b>${template.name}</b> (${fieldIndex + 1}/${fields.length})\nEntrez : <b>${field.label}</b>${
      field.required ? " *" : ""
    }${hint}`,
    replyMarkup: { inline_keyboard: rows },
  });
}

async function promptLoginPassword(chatId: string, identifier: string) {
  const user = await prisma.user.findUnique({ where: { identifier } });
  if (!user) {
    await sendTelegramMessage({
      chatId,
      message: `Aucun compte trouvé avec l'identifiant <code>${identifier}</code>.`,
      replyMarkup: unlinkedMenuMarkup(),
    });
    return;
  }
  if (user.isBlocked) {
    await sendTelegramMessage({
      chatId,
      message:
        "⛔ Ce compte est bloqué par l'administration. Contactez le support pour assistance.",
      replyMarkup: unlinkedMenuMarkup(),
    });
    return;
  }
  await setState(chatId, { step: "LOGIN_PASS", data: { identifier } });
  await sendTelegramMessage({
    chatId,
    message: `Compte <code>${identifier}</code> trouvé.\nEntrez maintenant votre <b>mot de passe</b> pour vous connecter :`,
  });
}

export async function processTelegramUpdate(update: TelegramUpdate) {
  const cfg = await getTelegramConfig();
  if (!cfg.enabled || !cfg.botToken) return;

  // A. Gestion des boutons inline (callback_query)
  if (update.callback_query) {
    const cq = update.callback_query;
    void answerCallbackQuery(cq.id);
    const chatId = cq.message?.chat?.id ? String(cq.message.chat.id) : null;
    const data = cq.data || "";
    if (!chatId) return;

    const user = await prisma.user.findFirst({ where: { telegramChatId: chatId } });

    if (
      user?.isBlocked &&
      data !== "menu:support" &&
      data !== "auth:logout" &&
      !data.startsWith("sup:") &&
      data !== "menu:notifs" &&
      !data.startsWith("notif:")
    ) {
      await sendTelegramMessage({
        chatId,
        userId: user.id,
        message: "⛔ Votre compte est bloqué. Seul le support reste accessible.",
        replyMarkup: {
          inline_keyboard: [[{ text: "🆘 Contacter le support", callback_data: "menu:support" }]],
        },
      });
      return;
    }

    if (data === "menu:home") {
      await setState(chatId, null);
      await sendMainMenu(chatId, user?.id);
      return;
    }
    if (data === "auth:login") {
      if (user) {
        await sendMainMenu(chatId, user.id);
        return;
      }
      await setState(chatId, { step: "LOGIN_ID", data: {} });
      await sendTelegramMessage({
        chatId,
        message:
          "<b>🔑 CONNEXION</b>\nEntrez votre <b>identifiant</b> à 10 caractères (ex: <code>ARC1234567</code>) :\n<i>(Tapez /annuler pour annuler)</i>",
      });
      return;
    }
    if (data === "auth:register") {
      if (user) {
        await sendMainMenu(chatId, user.id);
        return;
      }
      await setState(chatId, { step: "REG_LASTNAME", data: {} });
      await sendTelegramMessage({
        chatId,
        message: "<b>📝 CRÉATION DE COMPTE</b>\nEntrez votre <b>Nom de famille</b> :",
      });
      return;
    }
    if (data === "menu:cats") {
      await showCategories(chatId, user?.id);
      return;
    }
    if (data === "menu:search") {
      await setState(chatId, { step: "SEARCH_QUERY", data: {} });
      await sendTelegramMessage({
        chatId,
        userId: user?.id,
        message:
          "<b>🔍 RECHERCHE INTELLIGENTE</b>\nEntrez un mot-clé (ex: <code>quittance</code>, <code>location</code>, <code>facture</code>) :",
      });
      return;
    }
    if (data.startsWith("cat:")) {
      await showCategoryTemplates(chatId, data.slice(4), user?.id);
      return;
    }
    if (data.startsWith("tpl:")) {
      await showTemplateDetail(chatId, data.slice(4), user?.id);
      return;
    }
    if (data === "menu:notifs" || data.startsWith("notif:")) {
      if (!user) {
        await sendMainMenu(chatId);
        return;
      }
      if (data === "notif:allon") await setAllTelegramPrefs(user.id, true);
      else if (data === "notif:alloff") await setAllTelegramPrefs(user.id, false);
      else if (data.startsWith("notif:")) {
        const pref = data.slice(6);
        if (isPrefKey(pref)) await toggleTelegramPref(user.id, pref);
      }
      await sendNotifMenu(chatId, user.id);
      return;
    }
    if (data === "menu:support") {
      await sendTelegramMessage({
        chatId,
        userId: user?.id,
        message: "<b>🆘 SUPPORT CLIENT</b>\nSélectionnez le sujet de votre demande :",
        replyMarkup: {
          inline_keyboard: [
            [{ text: "🔑 Récupération de compte", callback_data: "sup:ACCOUNT_RECOVERY" }],
            [{ text: "💳 Problème de paiement", callback_data: "sup:PAYMENT_ISSUE" }],
            [{ text: "📄 Problème génération PDF", callback_data: "sup:PDF_ISSUE" }],
            [{ text: "⚠️ Réclamation", callback_data: "sup:COMPLAINT" }],
            [{ text: "💬 Demande générale", callback_data: "sup:GENERAL" }],
            [{ text: "⬅️ Retour", callback_data: "menu:home" }],
          ],
        },
      });
      return;
    }
    if (data.startsWith("sup:")) {
      await setState(chatId, {
        step: "SUPPORT_MSG",
        data: { category: data.slice(4) },
      });
      await sendTelegramMessage({
        chatId,
        userId: user?.id,
        message: "Décrivez votre demande en un message (tapez /annuler pour annuler) :",
      });
      return;
    }

    if (!user) {
      await sendMainMenu(chatId);
      return;
    }

    if (data === "auth:logout") {
      await prisma.user.update({
        where: { id: user.id },
        data: { telegramChatId: null },
      });
      await setState(chatId, null);
      await sendTelegramMessage({
        chatId,
        message: "Vous avez été déconnecté de votre compte sur Telegram.",
        replyMarkup: unlinkedMenuMarkup(),
      });
      return;
    }
    if (data === "auth:changepass") {
      await setState(chatId, { step: "CHANGE_PASS_OLD", data: {} });
      await sendTelegramMessage({
        chatId,
        userId: user.id,
        message: "Entrez votre <b>mot de passe actuel</b> :",
      });
      return;
    }
    if (data === "menu:wallet") {
      await showWallet(chatId, user.id);
      return;
    }
    if (data === "menu:history") {
      await showHistory(chatId, user.id);
      return;
    }
    if (data === "menu:favs") {
      await showFavorites(chatId, user.id);
      return;
    }
    if (data.startsWith("fav:")) {
      const templateId = data.slice(4);
      const existingFav = await prisma.favorite.findUnique({
        where: { userId_templateId: { userId: user.id, templateId } },
      });
      if (existingFav) {
        await prisma.favorite.delete({ where: { id: existingFav.id } });
      } else {
        await prisma.favorite.create({ data: { userId: user.id, templateId } });
      }
      await showTemplateDetail(chatId, templateId, user.id);
      return;
    }
    if (data === "menu:recharge") {
      await showRechargePackages(chatId, user.id);
      return;
    }
    if (data === "pkg:custom") {
      const rate = await getFcfaPerCredit();
      await setState(chatId, { step: "RECHARGE_CUSTOM_AMOUNT", data: {} });
      await sendTelegramMessage({
        chatId,
        userId: user.id,
        message: `Entrez le montant souhaité en <b>FCFA</b> (taux : ${rate} FCFA = 1 crédit) :`,
      });
      return;
    }
    if (data.startsWith("pkg:")) {
      const pkg = await prisma.creditPackage.findUnique({ where: { id: data.slice(4) } });
      if (pkg && pkg.isActive) {
        await startPackageRecharge(chatId, user.id, pkg.amountFcfa, pkg.credits);
      }
      return;
    }
    if (data === "menu:mytpls") {
      await showMyTemplates(chatId, user.id);
      return;
    }
    if (data === "menu:mydocs") {
      await showMyDocuments(chatId, user.id);
      return;
    }
    if (data.startsWith("doc:")) {
      const doc = await prisma.generatedDocument.findFirst({
        where: { id: data.slice(4), userId: user.id },
        include: { template: true },
      });
      if (!doc) {
        await sendTelegramMessage({ chatId, userId: user.id, message: "Document introuvable." });
        return;
      }
      if (doc.status === "FLAGGED") {
        await sendTelegramMessage({
          chatId,
          userId: user.id,
          message: `⚠️ Ce document est signalé pour vérification${
            doc.flagReason ? ` (${doc.flagReason})` : ""
          } et ne peut pas être téléchargé pour le moment.`,
        });
        return;
      }
      let buf = doc.pdfKey ? await readPrivateFile(doc.pdfKey) : null;
      if (!buf) {
        const pdfBytes = await generateDocumentPdf({
          templateName: doc.template.name,
          originalFileKey: doc.template.originalFileKey,
          fields: (doc.template.fields as unknown as TemplateField[]) || [],
          layout: (doc.template.layout as unknown as TemplateLayout | null) || null,
          fieldValues: (doc.fieldValues as Record<string, string>) || {},
          clauses: (doc.clauses as unknown as DocumentClause[] | null) || [],
          documentTitle: doc.title,
          generatedAt: doc.createdAt,
        });
        buf = Buffer.from(pdfBytes);
        if (doc.pdfKey?.startsWith("documents/")) {
          await savePrivateFileAtKey(doc.pdfKey, buf).catch(() => null);
        }
      }
      await sendTelegramDocument({
        chatId,
        userId: user.id,
        filename: `${doc.template.slug}.pdf`,
        buffer: buf,
        caption: doc.title,
      });
      return;
    }
    if (data.startsWith("buy_t:") || data.startsWith("buy_p2:") || data.startsWith("buy_p:")) {
      const tier = data.startsWith("buy_p2:")
        ? "PACK2"
        : data.startsWith("buy_t:")
        ? "TEMPORARY"
        : "PERMANENT";
      const templateId = data.slice(data.indexOf(":") + 1);
      try {
        const res = await purchaseTemplate(user.id, templateId, tier);
        await sendTelegramMessage({
          chatId,
          userId: user.id,
          message: `✅ <b>Achat confirmé !</b>\nTemplate : <b>${res.template.name}</b>\nNouveau solde : <b>${res.user.credits} crédits</b>`,
          replyMarkup: {
            inline_keyboard: [
              [{ text: "✏️ Remplir & Générer le PDF", callback_data: `fill:${templateId}` }],
              [{ text: "🏠 Menu principal", callback_data: "menu:home" }],
            ],
          },
        });
      } catch (err: unknown) {
        const errMsg = err instanceof Error ? err.message : "Erreur d'achat";
        await sendTelegramMessage({
          chatId,
          userId: user.id,
          message: `❌ ${errMsg}`,
          replyMarkup: {
            inline_keyboard: [
              [{ text: "💳 Recharger mon portefeuille", callback_data: "menu:recharge" }],
              [{ text: "🏠 Menu principal", callback_data: "menu:home" }],
            ],
          },
        });
      }
      return;
    }
    if (data.startsWith("fill:")) {
      const templateId = data.slice(5);
      const access = await hasAccessToTemplate(user.id, templateId);
      if (!access.hasAccess) {
        await showTemplateDetail(chatId, templateId, user.id);
        return;
      }
      await promptNextTemplateField(chatId, user.id, templateId, 0, {}, []);
      return;
    }
    if (data === "fclause_add") {
      const state = await getState(chatId);
      if (!state || state.step !== "FILL_FIELD") return;
      await setState(chatId, { step: "FILL_CLAUSE_TITLE", data: state.data });
      await sendTelegramMessage({
        chatId,
        userId: user.id,
        message: "Entrez le <b>titre</b> de la clause complémentaire :",
      });
      return;
    }
    if (data === "fgen") {
      const state = await getState(chatId);
      if (!state || state.step !== "FILL_FIELD") return;
      await askGenerateConfirmation(
        chatId,
        user.id,
        String(state.data.templateId),
        (state.data.values as Record<string, string>) || {},
        (state.data.clauses as DocumentClause[]) || []
      );
      return;
    }
    if (data === "fgen_ok") {
      const state = await getState(chatId);
      if (!state || state.step !== "FILL_FIELD") return;
      await finalizeAndSendPdf(
        chatId,
        user.id,
        String(state.data.templateId),
        (state.data.values as Record<string, string>) || {},
        (state.data.clauses as DocumentClause[]) || []
      );
      return;
    }
    if (data === "fskip" || data === "fdef" || data.startsWith("fsel:")) {
      const state = await getState(chatId);
      if (!state || state.step !== "FILL_FIELD") return;
      const templateId = String(state.data.templateId);
      const fieldIndex = Number(state.data.fieldIndex);
      const values = { ...(state.data.values as Record<string, string>) };
      const clauses = (state.data.clauses as DocumentClause[]) || [];

      const template = await prisma.template.findUnique({ where: { id: templateId } });
      if (!template) return;
      const fields = (template.fields as unknown as TemplateField[]) || [];
      const currentField = fields[fieldIndex];
      if (currentField) {
        values[currentField.key] =
          data === "fskip"
            ? ""
            : data === "fdef"
            ? currentField.defaultValue || ""
            : data.slice(5);
      }
      await promptNextTemplateField(
        chatId,
        user.id,
        templateId,
        fieldIndex + 1,
        values,
        clauses
      );
      return;
    }
    return;
  }

  // B. Gestion des messages entrants
  const message = update.message;
  const chatId = message?.chat?.id ? String(message.chat.id) : null;
  if (!chatId) return;

  // 1. Contact partagé (vérification stricte contact.user_id === from.id)
  if (message?.contact?.phone_number) {
    if (
      !message.contact.user_id ||
      !message.from?.id ||
      String(message.contact.user_id) !== String(message.from.id)
    ) {
      await sendTelegramMessage({
        chatId,
        message:
          "⚠️ Pour votre sécurité, veuillez partager votre propre numéro avec le bouton de partage Telegram (ne transférez pas un autre contact).",
      });
      return;
    }

    // Correspondance EXACTE uniquement (jamais sur les derniers chiffres : collisions entre pays).
    const rawPhone = normalizePhone(message.contact.phone_number);
    const digitsOnly = rawPhone.replace(/\D/g, "");

    const user =
      (await prisma.user.findUnique({ where: { phone: rawPhone } })) ||
      (await prisma.user.findUnique({ where: { phone: `+${digitsOnly}` } }));

    if (user && user.telegramChatId && user.telegramChatId !== chatId) {
      // Un compte déjà lié ne peut pas être "repris" par un autre chat via son numéro.
      await sendTelegramMessage({
        chatId,
        replyMarkup: { remove_keyboard: true },
        message:
          "Ce compte est déjà lié à un autre Telegram. Connectez-vous avec votre identifiant et mot de passe.",
      });
      await sendMainMenu(chatId);
      return;
    }

    if (user) {
      if (user.isBlocked) {
        await sendTelegramMessage({
          chatId,
          userId: user.id,
          replyMarkup: {
            inline_keyboard: [[{ text: "🆘 Contacter le support", callback_data: "menu:support" }]],
          },
          message:
            "⛔ Ce compte est bloqué. Le support reste ouvert : appuyez sur le bouton, choisissez un sujet, puis écrivez votre message.",
        });
        return;
      }
      await linkTelegramChat(user.id, chatId);
      await setState(chatId, null);
      await sendTelegramMessage({
        chatId,
        userId: user.id,
        replyMarkup: { remove_keyboard: true },
        message: `✅ Compte <code>${user.identifier}</code> associé automatiquement !`,
      });
      await sendMainMenu(chatId, user.id);
    } else {
      await sendTelegramMessage({
        chatId,
        replyMarkup: { remove_keyboard: true },
        message: "Aucun compte trouvé avec ce numéro. Vous pouvez en créer un ici :",
      });
      await sendMainMenu(chatId);
    }
    return;
  }

  const rawText = typeof message?.text === "string" ? message.text.trim() : "";
  const text = rawText.startsWith("/")
    ? (() => {
        const parts = rawText.split(/\s+/);
        const cmd = parts[0].split("@")[0].toLowerCase();
        return [cmd, ...parts.slice(1)].join(" ");
      })()
    : rawText;

  if (text === "/annuler") {
    await setState(chatId, null);
    await sendMainMenu(chatId);
    return;
  }

  // Deep link sécurisé généré depuis /mon-compte : /start LINK_<token>
  if (text.startsWith("/start LINK_")) {
    const token = text.slice("/start ".length).trim();
    const settingKey = `tg_link:${token}`;
    const row = await prisma.setting.findUnique({ where: { key: settingKey } });
    const payload = row?.value as { userId?: string; expiresAt?: number } | null;

    if (payload?.userId && payload.expiresAt && payload.expiresAt > Date.now()) {
      await prisma.setting.delete({ where: { key: settingKey } }).catch(() => null);
      const user = await prisma.user.findUnique({ where: { id: payload.userId } });
      if (user && !user.isBlocked) {
        await linkTelegramChat(user.id, chatId);
        await setState(chatId, null);
        await sendTelegramMessage({
          chatId,
          userId: user.id,
          message: `✅ Liaison confirmée pour <code>${user.identifier}</code> !`,
        });
        await sendMainMenu(chatId, user.id);
        return;
      }
    }
    await sendTelegramMessage({
      chatId,
      message: "Ce lien de liaison a expiré. Connectez-vous avec votre identifiant et mot de passe :",
      replyMarkup: unlinkedMenuMarkup(),
    });
    return;
  }

  const directIdMatch = text.match(/^(ARC|ADM)[A-Z0-9]{7}$/i);
  if (text.startsWith("/start")) {
    await setState(chatId, null);
    const parts = text.split(/\s+/);
    const code = parts[1]?.trim().toUpperCase();
    if (code && /^(ARC|ADM)[A-Z0-9]{7}$/i.test(code)) {
      await promptLoginPassword(chatId, code);
      return;
    }

    const existing = await prisma.user.findFirst({ where: { telegramChatId: chatId } });
    if (!existing) {
      await sendTelegramMessage({
        chatId,
        message:
          "Astuce : vous pouvez aussi associer par numéro de téléphone via le bouton du clavier :",
        replyMarkup: {
          keyboard: [
            [{ text: "Associer automatiquement avec mon numéro", request_contact: true }],
          ],
          resize_keyboard: true,
          one_time_keyboard: true,
        },
      });
    }
    await sendMainMenu(chatId, existing?.id);
    return;
  }

  const linkedUser = await prisma.user.findFirst({
    where: { telegramChatId: chatId },
  });

  if (linkedUser?.isBlocked) {
    const blockedState = await getState(chatId);
    const writingSupport = blockedState?.step === "SUPPORT_MSG";
    const supportCmd =
      text === "/support" || text === "/annuler" || text === "/notifications" || text === "/notif";
    if (!writingSupport && !supportCmd) {
      await sendTelegramMessage({
        chatId,
        userId: linkedUser.id,
        message:
          "⛔ <b>Compte bloqué</b>\nLe catalogue et les achats sont suspendus. Vous pouvez quand même écrire au support : choisissez un sujet, puis envoyez votre message.",
        replyMarkup: {
          inline_keyboard: [[{ text: "🆘 Contacter le support", callback_data: "menu:support" }]],
        },
      });
      return;
    }
  }

  if (directIdMatch && !linkedUser) {
    await promptLoginPassword(chatId, directIdMatch[0].toUpperCase());
    return;
  }

  // Commandes directes
  if (text === "/menu") {
    await setState(chatId, null);
    await sendMainMenu(chatId, linkedUser?.id);
    return;
  }
  if (text === "/connexion" && !linkedUser) {
    await setState(chatId, { step: "LOGIN_ID", data: {} });
    await sendTelegramMessage({
      chatId,
      message: "<b>🔑 CONNEXION</b>\nEntrez votre <b>identifiant</b> (ex: <code>ARC1234567</code>) :",
    });
    return;
  }
  if (text === "/solde") {
    if (!linkedUser) {
      await sendMainMenu(chatId);
    } else {
      await showWallet(chatId, linkedUser.id);
    }
    return;
  }
  if (text === "/recharger") {
    if (!linkedUser) {
      await sendMainMenu(chatId);
    } else {
      await showRechargePackages(chatId, linkedUser.id);
    }
    return;
  }
  if (text === "/catalogue") {
    await showCategories(chatId, linkedUser?.id);
    return;
  }
  if (text === "/documents") {
    if (!linkedUser) {
      await sendMainMenu(chatId);
    } else {
      await showMyDocuments(chatId, linkedUser.id);
    }
    return;
  }
  if (text === "/support") {
    await setState(chatId, { step: "SUPPORT_MSG", data: { category: "GENERAL" } });
    await sendTelegramMessage({
      chatId,
      userId: linkedUser?.id,
      message: "<b>🆘 SUPPORT CLIENT</b>\nÉcrivez votre message ci-dessous :",
    });
    return;
  }
  if ((text === "/notifications" || text === "/notif") && linkedUser) {
    await sendNotifMenu(chatId, linkedUser.id);
    return;
  }
  if (text === "/stop" && linkedUser) {
    await prisma.user.update({
      where: { id: linkedUser.id },
      data: { telegramEnabled: false },
    });
    await sendTelegramMessage({
      chatId,
      userId: linkedUser.id,
      message: "Notifications Telegram suspendues. Envoyez /activer pour reprendre.",
    });
    return;
  }
  if (text === "/activer" && linkedUser) {
    await prisma.user.update({
      where: { id: linkedUser.id },
      data: { telegramEnabled: true },
    });
    await sendTelegramMessage({
      chatId,
      userId: linkedUser.id,
      message: "Notifications Telegram réactivées.",
    });
    return;
  }
  if (text === "/aide" || text === "/help") {
    await sendTelegramMessage({
      chatId,
      userId: linkedUser?.id,
      message:
        "<b>Aide LES ARCHIVES</b>\n/menu — Menu\n/connexion — Se connecter\n/compte — Mon profil\n/solde — Solde\n/historique — Transactions\n/recharger — Recharger\n/catalogue — Catalogue\n/favoris — Favoris\n/templates — Mes accès\n/documents — Mes PDF\n/support — Support\n/site — Lien du site\n/notifications — Choisir les alertes\n/stop / /activer — Tout couper / tout reprendre\n/annuler — Annuler la saisie",
    });
    return;
  }

  if (text === "/compte" || text === "/profil") {
    if (!linkedUser) {
      await sendMainMenu(chatId);
    } else {
      await sendTelegramMessage({
        chatId,
        userId: linkedUser.id,
        message:
          `<b>Mon compte</b>\nIdentifiant : <code>${linkedUser.identifier}</code>\nNom : ${linkedUser.firstName} ${linkedUser.lastName}\nTéléphone : <code>${linkedUser.phone}</code>\nSolde : <b>${linkedUser.credits}</b> crédits\nStatut : ${linkedUser.isBlocked ? "bloqué" : "actif"}\nNotifications : ${linkedUser.telegramEnabled ? "activées" : "coupées"}`,
      });
    }
    return;
  }
  if (text === "/favoris") {
    if (!linkedUser) await sendMainMenu(chatId);
    else await showFavorites(chatId, linkedUser.id);
    return;
  }
  if (text === "/historique") {
    if (!linkedUser) await sendMainMenu(chatId);
    else await showHistory(chatId, linkedUser.id);
    return;
  }
  if (text === "/templates" || text === "/mes-templates" || text === "/acces") {
    if (!linkedUser) await sendMainMenu(chatId);
    else await showMyTemplates(chatId, linkedUser.id);
    return;
  }
  if (text === "/site" || text === "/lien") {
    await sendTelegramMessage({
      chatId,
      userId: linkedUser?.id,
      message:
        "Site : https://les-archives.vercel.app\nConnexion : https://les-archives.vercel.app/connexion\nCatalogue : https://les-archives.vercel.app/templates",
    });
    return;
  }

  // C. Traitement des flux conversationnels
  const state = await getState(chatId);
  if (state) {
    // 0) Connexion par ID + Mot de passe
    if (state.step === "LOGIN_ID" && text) {
      await promptLoginPassword(chatId, text.toUpperCase());
      return;
    }
    if (state.step === "LOGIN_PASS" && text) {
      // Le mot de passe ne doit pas rester dans l'historique de la conversation.
      await deleteTelegramMessage(chatId, message?.message_id);
      const identifier = String(state.data.identifier || "");
      if (!(await rateLimit("tg-login-id", identifier, 10, 15 * 60 * 1000))) {
        await setState(chatId, null);
        await sendTelegramMessage({
          chatId,
          message: "Trop de tentatives sur ce compte. Réessayez dans 15 minutes ou contactez le support.",
        });
        return;
      }
      const recentFails = await prisma.auditLog.count({
        where: {
          action: "TG_LOGIN_FAILED",
          entityId: chatId,
          createdAt: { gte: new Date(Date.now() - 15 * 60 * 1000) },
        },
      });
      if (recentFails >= 5) {
        await setState(chatId, null);
        await sendTelegramMessage({
          chatId,
          message:
            "Trop de tentatives échouées. Réessayez dans 15 minutes ou contactez le support.",
        });
        return;
      }

      const candidate = await prisma.user.findUnique({ where: { identifier } });
      if (!candidate || candidate.isBlocked || !(await verifyPassword(text, candidate.passwordHash))) {
        await prisma.auditLog.create({
          data: {
            action: "TG_LOGIN_FAILED",
            entity: "TelegramChat",
            entityId: chatId,
            details: { identifier },
          },
        });
        await sendTelegramMessage({
          chatId,
          message: "❌ Mot de passe incorrect. Réessayez ou tapez /annuler :",
        });
        return;
      }

      await linkTelegramChat(candidate.id, chatId, { lastLoginAt: new Date() });
      await setState(chatId, null);
      await sendTelegramMessage({
        chatId,
        userId: candidate.id,
        replyMarkup: { remove_keyboard: true },
        message: `✅ Connexion réussie ! Bonjour <b>${escapeHtml(candidate.firstName)}</b>.`,
      });
      await sendMainMenu(chatId, candidate.id);
      return;
    }

    // Changement de mot de passe
    if (state.step === "CHANGE_PASS_OLD" && linkedUser && text) {
      await deleteTelegramMessage(chatId, message?.message_id);
      const full = await prisma.user.findUnique({ where: { id: linkedUser.id } });
      if (!full || !(await verifyPassword(text, full.passwordHash))) {
        await sendTelegramMessage({
          chatId,
          userId: linkedUser.id,
          message: "❌ Mot de passe actuel incorrect. Réessayez ou tapez /annuler :",
        });
        return;
      }
      await setState(chatId, { step: "CHANGE_PASS_NEW", data: {} });
      await sendTelegramMessage({
        chatId,
        userId: linkedUser.id,
        message: "Entrez votre <b>nouveau mot de passe</b> (minimum 8 caractères) :",
      });
      return;
    }
    if (state.step === "CHANGE_PASS_NEW" && linkedUser && text) {
      await deleteTelegramMessage(chatId, message?.message_id);
      if (!isStrongEnoughPassword(text)) {
        await sendTelegramMessage({
          chatId,
          userId: linkedUser.id,
          message:
            "Le mot de passe doit contenir au moins 8 caractères, dont une lettre et un chiffre. Réessayez :",
        });
        return;
      }
      const passwordHash = await hashPassword(text);
      await prisma.user.update({
        where: { id: linkedUser.id },
        data: { passwordHash },
      });
      await revokeUserSessions(linkedUser.id); // déconnecte les sessions web existantes
      await setState(chatId, null);
      await createNotification(linkedUser.id, {
        type: "SYSTEM",
        title: "Mot de passe modifié",
        message: "Votre mot de passe LES ARCHIVES a été modifié avec succès.",
      });
      await sendMainMenu(chatId, linkedUser.id);
      return;
    }

    // 1) Inscription guidée
    if (state.step === "REG_LASTNAME" && text) {
      await setState(chatId, {
        step: "REG_FIRSTNAME",
        data: { lastName: text.slice(0, 50) },
      });
      await sendTelegramMessage({ chatId, message: "Entrez votre <b>Prénom</b> :" });
      return;
    }
    if (state.step === "REG_FIRSTNAME" && text) {
      await setState(chatId, {
        step: "REG_PHONE",
        data: { ...state.data, firstName: text.slice(0, 50) },
      });
      await sendTelegramMessage({
        chatId,
        message: "Entrez votre <b>Numéro de téléphone</b> (ex: +22997000000) :",
      });
      return;
    }
    if (state.step === "REG_PHONE" && text) {
      const phone = normalizePhone(text);
      if (phone.length < 8) {
        await sendTelegramMessage({
          chatId,
          message: "Numéro invalide. Réessayez (ex: +22997000000) :",
        });
        return;
      }
      const exists = await prisma.user.findUnique({ where: { phone } });
      if (exists) {
        await setState(chatId, null);
        await sendTelegramMessage({
          chatId,
          message:
            "Ce numéro est déjà associé à un compte. Connectez-vous avec votre identifiant et votre mot de passe, ou contactez le support si vous les avez perdus.",
          replyMarkup: unlinkedMenuMarkup(),
        });
        return;
      }
      if (!(await rateLimit("tg-register", chatId, 2, 24 * 60 * 60 * 1000))) {
        await setState(chatId, null);
        await sendTelegramMessage({
          chatId,
          message: "Trop de créations de compte depuis ce chat. Contactez le support.",
        });
        return;
      }
      const identifier = await generateUniqueIdentifier();
      const plainPassword = generatePassword(12);
      const passwordHash = await hashPassword(plainPassword);
      const created = await prisma.user.create({
        data: {
          identifier,
          firstName: String(state.data.firstName),
          lastName: String(state.data.lastName),
          phone,
          passwordHash,
          role: "USER",
          telegramChatId: chatId,
          telegramEnabled: true,
        },
      });
      await setState(chatId, null);
      await prisma.notification.create({
        data: {
          userId: created.id,
          type: "SYSTEM",
          title: "Bienvenue sur LES ARCHIVES",
          message: `Votre compte (${created.identifier}) a été créé via Telegram.`,
          link: "/mon-compte",
        },
      });
      await notifyAdminsTelegram(
        `👤 <b>Nouvelle inscription (Telegram)</b>\nNom : ${escapeHtml(created.firstName)} ${escapeHtml(created.lastName)}\nID : <code>${escapeHtml(created.identifier)}</code>\nTél : ${escapeHtml(created.phone)}`
      );
      await sendTelegramMessage({
        chatId,
        userId: created.id,
        message: `✅ <b>Compte créé avec succès !</b>\n\nIdentifiant : <code>${created.identifier}</code>\nMot de passe : <code>${plainPassword}</code>\n\n⚠️ Conservez ces clés d'accès dans un endroit sûr.`,
        replyMarkup: mainMenuMarkup(),
      });
      return;
    }

    // Recherche intelligente
    if (state.step === "SEARCH_QUERY" && text) {
      await setState(chatId, null);
      const matches = await prisma.template.findMany({
        where: {
          isPublished: true,
          isVisible: true,
          OR: [
            { name: { contains: text, mode: "insensitive" } },
            { description: { contains: text, mode: "insensitive" } },
            { keywords: { contains: text, mode: "insensitive" } },
            { category: { name: { contains: text, mode: "insensitive" } } },
          ],
        },
        take: 10,
      });
      const rows = matches.map((t) => [
        {
          text: `${t.name} (${t.temporaryPrice}/${t.permanentPrice} cr.)`,
          callback_data: `tpl:${t.id}`,
        },
      ]);
      rows.push([{ text: "⬅️ Menu principal", callback_data: "menu:home" }]);
      await sendTelegramMessage({
        chatId,
        userId: linkedUser?.id,
        message:
          matches.length === 0
            ? `Aucun template trouvé pour « ${escapeHtml(text)} ».`
            : `<b>🔍 Résultats pour « ${escapeHtml(text)} » :</b>`,
        replyMarkup: { inline_keyboard: rows },
      });
      return;
    }

    // 2) Montant libre de recharge
    if (state.step === "RECHARGE_CUSTOM_AMOUNT" && linkedUser && text) {
      const amountFcfa = parseInt(text.replace(/\D/g, ""), 10);
      const rate = await getFcfaPerCredit();
      const credits = Math.floor(amountFcfa / rate);
      if (!amountFcfa || credits <= 0 || amountFcfa > 5_000_000) {
        await sendTelegramMessage({
          chatId,
          userId: linkedUser.id,
          message: `Montant invalide. Minimum : ${rate} FCFA, maximum : 5 000 000 FCFA.`,
        });
        return;
      }
      await startPackageRecharge(chatId, linkedUser.id, amountFcfa, credits);
      return;
    }

    // 3) Réception référence ou preuve photo/PDF de recharge
    if (state.step === "RECHARGE_PROOF" && linkedUser) {
      const amountFcfa = Number(state.data.amountFcfa);
      const credits = Number(state.data.credits);
      let paymentRef: string | undefined =
        text ? text.slice(0, 100) : message?.caption?.slice(0, 100) || undefined;
      let proofUrl: string | undefined;

      const photoList = message?.photo;
      const docFile = message?.document;
      const fileId =
        photoList && photoList.length > 0
          ? photoList[photoList.length - 1].file_id
          : docFile?.file_id;

      if (fileId) {
        const dl = await downloadTelegramFile(fileId);
        if (dl) {
          const kind = dl.buffer.length <= 5 * 1024 * 1024 ? sniffProofType(dl.buffer) : null;
          if (!kind) {
            await sendTelegramMessage({
              chatId,
              userId: linkedUser.id,
              message: "❌ Fichier refusé : envoyez une image JPG/PNG/WEBP ou un PDF de 5 Mo maximum.",
            });
            return;
          }
          proofUrl = await savePrivateFile("proofs", `proof${PROOF_EXT[kind]}`, dl.buffer);
        }
      }

      if (!paymentRef && !proofUrl) {
        await sendTelegramMessage({
          chatId,
          userId: linkedUser.id,
          message: "Veuillez envoyer une référence texte OU une photo/PDF de votre reçu.",
        });
        return;
      }

      const paymentRefKey = paymentReferenceKey(paymentRef);
      if (paymentRef && paymentRefKey) {
        const dup = await prisma.recharge.findFirst({
          where: {
            status: { in: ["PENDING", "APPROVED"] },
            OR: [{ paymentRefKey }, { paymentRef }],
          },
          select: { id: true },
        });
        if (dup) {
          await sendTelegramMessage({
            chatId,
            userId: linkedUser.id,
            message: "❌ Cette référence de transaction a déjà été utilisée.",
          });
          return;
        }
      }
      if (!(await rateLimit("recharge", linkedUser.id, 10, 60 * 60 * 1000))) {
        await sendTelegramMessage({
          chatId,
          userId: linkedUser.id,
          message: "Trop de demandes de recharge. Réessayez plus tard.",
        });
        return;
      }
      let recharge: Awaited<ReturnType<typeof prisma.recharge.create>>;
      try {
        recharge = await prisma.recharge.create({
          data: {
            userId: linkedUser.id,
            amountFcfa,
            credits,
            status: "PENDING",
            paymentRef,
            paymentRefKey,
            proofUrl,
          },
        });
      } catch (error) {
        if (paymentRefKey && typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
          await sendTelegramMessage({
            chatId,
            userId: linkedUser.id,
            message: "❌ Cette référence de transaction a déjà été utilisée.",
          });
          return;
        }
        throw error;
      }

      await setState(chatId, null);
      await prisma.notification.create({
        data: {
          userId: linkedUser.id,
          type: "RECHARGE",
          title: "Demande de recharge enregistrée",
          message: `Demande via Telegram : ${amountFcfa.toLocaleString("fr-FR")} FCFA (${credits} crédits) en attente de validation.`,
          link: "/mon-compte/recharger",
        },
      });

      await notifyPaymentRequest({
        source: "telegram",
        rechargeId: recharge.id,
        identifier: linkedUser.identifier,
        name: `${linkedUser.firstName} ${linkedUser.lastName}`,
        amountFcfa,
        credits,
        paymentRef,
        proofKey: proofUrl,
      });

      await sendTelegramMessage({
        chatId,
        userId: linkedUser.id,
        message: `✅ <b>Demande de recharge enregistrée !</b>\nMontant : ${amountFcfa.toLocaleString("fr-FR")} FCFA (${credits} crédits)\nVous recevrez une notification ici dès validation par l'administration.`,
        replyMarkup: mainMenuMarkup(),
      });
      return;
    }

    // 4) Remplissage étape par étape d'un template + clauses
    if (state.step === "FILL_FIELD" && linkedUser && text) {
      const templateId = String(state.data.templateId);
      const fieldIndex = Number(state.data.fieldIndex);
      const values = { ...(state.data.values as Record<string, string>) };
      const clauses = (state.data.clauses as DocumentClause[]) || [];

      const template = await prisma.template.findUnique({ where: { id: templateId } });
      if (!template) {
        await setState(chatId, null);
        return;
      }
      const fields = (template.fields as unknown as TemplateField[]) || [];
      const currentField = fields[fieldIndex];
      if (currentField) {
        if (currentField.type === "table") {
          const cols =
            currentField.columns && currentField.columns.length > 0
              ? currentField.columns
              : [
                  { key: "designation", label: "Désignation" },
                  { key: "quantite", label: "Qté" },
                  { key: "prix_unitaire", label: "Prix" },
                  { key: "total", label: "Total" },
                ];
          const parsedRows = text
            .split("\n")
            .map((line) => line.trim())
            .filter(Boolean)
            .map((line) => {
              const cells = line.split("|").map((c) => c.trim());
              const obj: Record<string, string> = {};
              cols.forEach((c, idx) => {
                obj[c.key] = cells[idx] || "";
              });
              return obj;
            });
          values[currentField.key] = JSON.stringify(parsedRows);
        } else {
          values[currentField.key] = text;
        }
      }
      await promptNextTemplateField(
        chatId,
        linkedUser.id,
        templateId,
        fieldIndex + 1,
        values,
        clauses
      );
      return;
    }

    if (state.step === "FILL_CLAUSE_TITLE" && linkedUser && text) {
      await setState(chatId, {
        step: "FILL_CLAUSE_CONTENT",
        data: { ...state.data, pendingClauseTitle: text.slice(0, 150) },
      });
      await sendTelegramMessage({
        chatId,
        userId: linkedUser.id,
        message: "Entrez maintenant le <b>contenu</b> de cette clause :",
      });
      return;
    }

    if (state.step === "FILL_CLAUSE_CONTENT" && linkedUser && text) {
      const clauses = [
        ...((state.data.clauses as DocumentClause[]) || []),
        {
          title: String(state.data.pendingClauseTitle || "Clause particulière"),
          content: text.slice(0, 2000),
        },
      ];
      const { pendingClauseTitle: _ignored, ...restData } = state.data;
      const nextData: Record<string, unknown> = { ...restData, clauses };
      await setState(chatId, { step: "FILL_FIELD", data: nextData });
      await sendTelegramMessage({
        chatId,
        userId: linkedUser.id,
        message: `Clause ajoutée (${clauses.length} au total). Continuer ?`,
        replyMarkup: {
          inline_keyboard: [
            [{ text: "➕ Ajouter une autre clause", callback_data: "fclause_add" }],
            [{ text: "✅ Générer le PDF maintenant", callback_data: "fgen" }],
          ],
        },
      });
      return;
    }

    // 5) Ticket Support
    if (state.step === "SUPPORT_MSG" && text) {
      const validCats = [
        "ACCOUNT_RECOVERY",
        "PAYMENT_ISSUE",
        "PDF_ISSUE",
        "COMPLAINT",
        "GENERAL",
      ] as const;
      const catRaw = String(state.data.category || "GENERAL");
      const category = validCats.includes(catRaw as (typeof validCats)[number])
        ? (catRaw as (typeof validCats)[number])
        : "GENERAL";

      if (!(await rateLimit("tg-support", chatId, 10, 60 * 60 * 1000))) {
        await setState(chatId, null);
        await sendTelegramMessage({ chatId, message: "Trop de demandes. Réessayez plus tard." });
        return;
      }
      await prisma.assistanceRequest.create({
        data: {
          userId: linkedUser?.id,
          category,
          firstName: linkedUser?.firstName || message?.from?.first_name || "Telegram",
          lastName: linkedUser?.lastName || message?.from?.username || "Client",
          phone: linkedUser?.phone || `TG:${chatId}`,
          message: text.slice(0, 1500),
          status: "OPEN",
        },
      });
      await setState(chatId, null);
      await notifyAdminsTelegram(
        `🆘 <b>Nouveau ticket support (${category})</b>\nDe : ${
          linkedUser ? `${escapeHtml(linkedUser.identifier)} (${escapeHtml(linkedUser.firstName)})` : `Telegram ${chatId}`
        }\nMessage : ${escapeHtml(text.slice(0, 200))}`
      );
      await sendTelegramMessage({
        chatId,
        userId: linkedUser?.id,
        message: "✅ Votre demande a été transmise au support client.",
        replyMarkup: linkedUser ? mainMenuMarkup() : unlinkedMenuMarkup(),
      });
      return;
    }
  }

  // Fallback : afficher le menu principal
  await sendMainMenu(chatId, linkedUser?.id);
}
