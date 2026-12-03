import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getAllowCustomRecharge, getFcfaPerCredit } from "@/lib/settings";
import { savePrivateFile } from "@/lib/storage";
import { createNotification, notifyAdminsTelegram } from "@/lib/notifications";

const ALLOWED_PROOF_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

const jsonSchema = z.object({
  packageId: z.string().optional(),
  amountFcfa: z.number().int().positive().optional(),
  paymentRef: z.string().max(100).optional(),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });

  const recharges = await prisma.recharge.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ recharges });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });

  try {
    const contentType = req.headers.get("content-type") || "";
    let packageId: string | undefined;
    let customAmountFcfa: number | undefined;
    let paymentRef: string | undefined;
    let proofUrl: string | undefined;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const rawPkg = formData.get("packageId");
      const rawAmount = formData.get("amountFcfa");
      const rawRef = formData.get("paymentRef");
      const proofFile = formData.get("proof");

      packageId = typeof rawPkg === "string" && rawPkg ? rawPkg : undefined;
      customAmountFcfa =
        typeof rawAmount === "string" && rawAmount
          ? parseInt(rawAmount, 10)
          : undefined;
      paymentRef =
        typeof rawRef === "string" && rawRef.trim() ? rawRef.trim().slice(0, 100) : undefined;

      if (proofFile instanceof File && proofFile.size > 0) {
        if (proofFile.size > 5 * 1024 * 1024) {
          return NextResponse.json(
            { error: "Le justificatif ne doit pas dépasser 5 Mo." },
            { status: 400 }
          );
        }
        if (!ALLOWED_PROOF_MIME.has(proofFile.type)) {
          return NextResponse.json(
            { error: "Format de preuve non supporté (JPG, PNG, WEBP ou PDF)." },
            { status: 400 }
          );
        }
        const buffer = Buffer.from(await proofFile.arrayBuffer());
        proofUrl = await savePrivateFile("proofs", proofFile.name, buffer);
      }
    } else {
      const body = await req.json();
      const data = jsonSchema.parse(body);
      packageId = data.packageId;
      customAmountFcfa = data.amountFcfa;
      paymentRef = data.paymentRef?.trim() || undefined;
    }

    let amountFcfa: number;
    let credits: number;

    if (packageId) {
      const pkg = await prisma.creditPackage.findUnique({
        where: { id: packageId },
      });
      if (!pkg || !pkg.isActive) {
        return NextResponse.json({ error: "Package introuvable" }, { status: 404 });
      }
      amountFcfa = pkg.amountFcfa;
      credits = pkg.credits;
    } else if (customAmountFcfa && Number.isInteger(customAmountFcfa) && customAmountFcfa > 0) {
      const allowCustom = await getAllowCustomRecharge();
      if (!allowCustom) {
        return NextResponse.json(
          { error: "Veuillez sélectionner un pack prédéfini." },
          { status: 400 }
        );
      }
      const rate = await getFcfaPerCredit();
      credits = Math.floor(customAmountFcfa / rate);
      if (credits <= 0) {
        return NextResponse.json(
          { error: `Montant minimum : ${rate} FCFA (1 crédit).` },
          { status: 400 }
        );
      }
      amountFcfa = customAmountFcfa;
    } else {
      return NextResponse.json({ error: "Package ou montant requis" }, { status: 400 });
    }

    if (!paymentRef && !proofUrl) {
      return NextResponse.json(
        { error: "Veuillez indiquer une référence de transaction ou joindre une preuve de paiement." },
        { status: 400 }
      );
    }

    const recharge = await prisma.recharge.create({
      data: {
        userId: user.id,
        amountFcfa,
        credits,
        status: "PENDING",
        paymentRef,
        proofUrl,
      },
    });

    await createNotification(user.id, {
      type: "RECHARGE",
      title: "Demande de recharge enregistrée",
      message: `Votre demande de ${amountFcfa.toLocaleString("fr-FR")} FCFA (${credits} crédits) est en attente de vérification par l'administration.`,
      link: "/mon-compte/recharger",
    });

    await notifyAdminsTelegram(
      `🔔 <b>Nouvelle recharge en attente</b>\nClient : <code>${user.identifier}</code> (${user.firstName} ${user.lastName})\nMontant : <b>${amountFcfa.toLocaleString("fr-FR")} FCFA</b> (${credits} cr.)\nRéf : ${paymentRef || "Preuve jointe"}`
    );

    return NextResponse.json({
      success: true,
      recharge,
      message:
        "Votre demande de recharge a été enregistrée. Elle sera validée par un administrateur après vérification du paiement.",
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Données invalides" }, { status: 400 });
    }
    console.error("[Recharge]", error);
    return NextResponse.json({ error: "Erreur" }, { status: 500 });
  }
}
