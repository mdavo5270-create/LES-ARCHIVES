import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getAllowCustomRecharge, getFcfaPerCredit } from "@/lib/settings";
import { savePrivateFile } from "@/lib/storage";
import { createNotification, notifyAdminsTelegram } from "@/lib/notifications";
import { rateLimit, TOO_MANY } from "@/lib/rate-limit";
import { escapeHtml } from "@/lib/html";
import { PROOF_EXT, sniffProofType } from "@/lib/upload-check";
import { paymentReferenceKey } from "@/lib/payment-reference";

const MAX_RECHARGE_FCFA = 5_000_000;
const MAX_PENDING_RECHARGES = 5;

const ALLOWED_PROOF_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

const jsonSchema = z.object({
  packageId: z.string().optional(),
  amountFcfa: z.number().int().positive().max(MAX_RECHARGE_FCFA).optional(),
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

  if (!(await rateLimit("recharge", user.id, 10, 60 * 60 * 1000))) {
    return NextResponse.json(TOO_MANY, { status: 429 });
  }
  const pending = await prisma.recharge.count({ where: { userId: user.id, status: "PENDING" } });
  if (pending >= MAX_PENDING_RECHARGES) {
    return NextResponse.json(
      { error: "Vous avez déjà plusieurs demandes en attente. Patientez le temps de leur validation." },
      { status: 429 }
    );
  }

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
        // Contrôle du contenu réel (octets magiques), pas du type déclaré par le client.
        const kind = sniffProofType(buffer);
        if (!kind) {
          return NextResponse.json(
            { error: "Le fichier n'est pas une image JPG/PNG/WEBP ou un PDF valide." },
            { status: 400 }
          );
        }
        proofUrl = await savePrivateFile("proofs", `proof${PROOF_EXT[kind]}`, buffer);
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
      if (customAmountFcfa > MAX_RECHARGE_FCFA) {
        return NextResponse.json(
          { error: `Montant maximum par recharge : ${MAX_RECHARGE_FCFA.toLocaleString("fr-FR")} FCFA.` },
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

    // Une même référence de paiement ne peut pas justifier deux recharges (fraude par réutilisation).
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
        return NextResponse.json(
          { error: "Cette référence de transaction a déjà été utilisée." },
          { status: 409 }
        );
      }
    }

    const recharge = await prisma.recharge.create({
      data: {
        userId: user.id,
        amountFcfa,
        credits,
        status: "PENDING",
        paymentRef,
        paymentRefKey,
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
      `🔔 <b>Nouvelle recharge en attente</b>\nClient : <code>${escapeHtml(user.identifier)}</code> (${escapeHtml(user.firstName)} ${escapeHtml(user.lastName)})\nMontant : <b>${amountFcfa.toLocaleString("fr-FR")} FCFA</b> (${credits} cr.)\nRéf : ${escapeHtml(paymentRef || "Preuve jointe")}`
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
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json(
        { error: "Cette référence de transaction a déjà été utilisée." },
        { status: 409 }
      );
    }
    console.error("[Recharge]", error);
    return NextResponse.json({ error: "Erreur" }, { status: 500 });
  }
}
