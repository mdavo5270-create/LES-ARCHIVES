/**
 * Module WhatsApp Business API
 * À configurer avec les credentials Meta
 */

interface WhatsAppMessage {
  to: string; // numéro international sans +
  body: string;
}

export async function sendWhatsAppMessage({
  to,
  body,
}: WhatsAppMessage): Promise<boolean> {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;

  if (!token || !phoneNumberId) {
    console.log("[WhatsApp Mock]", to, body);
    return true; // Mode développement
  }

  try {
    const response = await fetch(
      `https://graph.facebook.com/v18.0/${phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: to.replace(/\D/g, ""),
          type: "text",
          text: { body },
        }),
      }
    );

    if (!response.ok) {
      console.error("[WhatsApp Error]", await response.text());
      return false;
    }
    return true;
  } catch (error) {
    console.error("[WhatsApp Exception]", error);
    return false;
  }
}

export async function notifyAccountCreated(
  phone: string,
  identifier: string,
  firstName: string
) {
  return sendWhatsAppMessage({
    to: phone,
    body: `Bienvenue sur LES ARCHIVES, ${firstName} !\n\nVotre compte a été créé avec succès.\nIdentifiant : ${identifier}\n\nConservez soigneusement votre identifiant et votre mot de passe. Ils sont vos clés d'accès.`,
  });
}

export async function notifyRecharge(
  phone: string,
  amountFcfa: number,
  credits: number,
  newBalance: number
) {
  return sendWhatsAppMessage({
    to: phone,
    body: `Votre portefeuille LES ARCHIVES vient d'être crédité.\n\nMontant reçu : ${amountFcfa.toLocaleString("fr-FR")} FCFA\nCrédits ajoutés : ${credits}\nNouveau solde : ${newBalance} crédits.`,
  });
}

export async function notifyPurchase(
  phone: string,
  templateName: string,
  type: "TEMPORARY" | "PERMANENT"
) {
  const msg =
    type === "TEMPORARY"
      ? `Votre achat a été confirmé. Vous disposez maintenant d'un accès à « ${templateName} » pendant 24 heures.`
      : `Votre achat définitif de « ${templateName} » a été confirmé. Le template est maintenant dans votre bibliothèque permanente.`;
  return sendWhatsAppMessage({ to: phone, body: msg });
}
