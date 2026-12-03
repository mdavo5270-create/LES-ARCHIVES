import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { notifyAdminsTelegram } from "@/lib/notifications";
import { escapeHtml } from "@/lib/html";
import {
  getAllowCustomRecharge,
  getFcfaPerCredit,
  getPaymentInstructions,
  getSetting,
  getTemporaryHours,
  setSetting,
} from "@/lib/settings";

const schema = z.object({
  fcfaPerCredit: z.number().int().positive(),
  temporaryAccessHours: z.number().int().positive().max(720),
  allowCustomRecharge: z.boolean(),
  paymentInstructions: z.object({
    provider: z.string().min(2).max(200),
    accountNumber: z.string().min(2).max(100),
    accountName: z.string().min(2).max(120),
    instructions: z.string().min(2).max(1000),
  }),
  identity: z
    .object({
      platformName: z.string().min(2).max(100),
      logoUrl: z.string().max(400).refine((v) => v === "" || /^(https:\/\/|\/)/.test(v), "URL https ou chemin relatif uniquement"),
      faviconUrl: z.string().max(400).refine((v) => v === "" || /^(https:\/\/|\/)/.test(v), "URL https ou chemin relatif uniquement"),
      contactInfo: z.string().max(400),
    })
    .optional(),
});

export async function GET() {
  const admin = await requireAdminPermission("settings.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const [
    fcfaPerCredit,
    temporaryAccessHours,
    allowCustomRecharge,
    paymentInstructions,
    identity,
  ] = await Promise.all([
    getFcfaPerCredit(),
    getTemporaryHours(),
    getAllowCustomRecharge(),
    getPaymentInstructions(),
    getSetting("platform_identity", {
      platformName: "LES ARCHIVES",
      logoUrl: "",
      faviconUrl: "",
      contactInfo: "+229 97 00 00 00 · support@lesarchives.com",
    }),
  ]);

  return NextResponse.json({
    fcfaPerCredit,
    temporaryAccessHours,
    allowCustomRecharge,
    paymentInstructions,
    identity,
  });
}

export async function POST(req: NextRequest) {
  const admin = await requireAdminPermission("settings.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  try {
    const body = await req.json();
    const data = schema.parse(body);

    // Le numéro de réception des paiements est la donnée la plus sensible : on détecte et on alerte.
    const previousPayment = await getPaymentInstructions();
    const paymentChanged =
      previousPayment.accountNumber !== data.paymentInstructions.accountNumber ||
      previousPayment.accountName !== data.paymentInstructions.accountName ||
      previousPayment.provider !== data.paymentInstructions.provider;

    await Promise.all([
      setSetting("fcfa_per_credit", data.fcfaPerCredit),
      setSetting("temporary_access_hours", data.temporaryAccessHours),
      setSetting("allow_custom_recharge", data.allowCustomRecharge),
      setSetting("payment_instructions", data.paymentInstructions),
      ...(data.identity ? [setSetting("platform_identity", data.identity)] : []),
    ]);

    await prisma.auditLog.create({
      data: {
        userId: admin.id,
        action: "SETTINGS_UPDATED",
        entity: "Setting",
        details: data,
      },
    });

    if (paymentChanged) {
      await prisma.auditLog.create({
        data: {
          userId: admin.id,
          action: "PAYMENT_INSTRUCTIONS_CHANGED",
          entity: "Setting",
          details: { from: previousPayment, to: data.paymentInstructions },
        },
      });
      await notifyAdminsTelegram(
        `⚠️ <b>Coordonnées de paiement modifiées</b>\nPar : <code>${escapeHtml(admin.identifier)}</code>\nNouveau numéro : <code>${escapeHtml(data.paymentInstructions.accountNumber)}</code> (${escapeHtml(data.paymentInstructions.accountName)})\nSi ce n'est pas vous, bloquez ce compte immédiatement.`
      );
    }

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Données invalides";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
