import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  packageId: z.string().optional(),
  amountFcfa: z.number().int().positive().optional(),
  paymentRef: z.string().max(100).optional(),
  proofUrl: z.string().url().optional(),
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
    const body = await req.json();
    const data = schema.parse(body);

    let amountFcfa: number;
    let credits: number;

    if (data.packageId) {
      const pkg = await prisma.creditPackage.findUnique({
        where: { id: data.packageId },
      });
      if (!pkg || !pkg.isActive) {
        return NextResponse.json({ error: "Package introuvable" }, { status: 404 });
      }
      amountFcfa = pkg.amountFcfa;
      credits = pkg.credits;
    } else if (data.amountFcfa) {
      // Fallback simple : 1 crédit = 100 FCFA (configurable via settings plus tard)
      amountFcfa = data.amountFcfa;
      credits = Math.floor(amountFcfa / 100);
    } else {
      return NextResponse.json({ error: "Package ou montant requis" }, { status: 400 });
    }

    const recharge = await prisma.recharge.create({
      data: {
        userId: user.id,
        amountFcfa,
        credits,
        status: "PENDING",
        paymentRef: data.paymentRef,
        proofUrl: data.proofUrl,
      },
    });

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
