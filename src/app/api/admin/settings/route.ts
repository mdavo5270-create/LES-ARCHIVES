import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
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
      logoUrl: z.string().max(400),
      faviconUrl: z.string().max(400),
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

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Données invalides";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
