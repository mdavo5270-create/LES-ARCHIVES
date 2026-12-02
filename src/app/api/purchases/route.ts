import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { purchaseTemplate } from "@/lib/credits";
import { notifyPurchase } from "@/lib/whatsapp";
import { prisma } from "@/lib/prisma";

const schema = z.object({
  templateId: z.string(),
  type: z.enum(["TEMPORARY", "PERMANENT"]),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });

  const purchases = await prisma.purchase.findMany({
    where: { userId: user.id, isActive: true },
    include: {
      template: {
        select: {
          id: true,
          name: true,
          slug: true,
          imageUrl: true,
          temporaryPrice: true,
          permanentPrice: true,
          category: { select: { name: true, slug: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  // Filtrer les temporaires expirés
  const now = new Date();
  const valid = purchases.filter(
    (p) => p.type === "PERMANENT" || (p.expiresAt && p.expiresAt > now)
  );

  return NextResponse.json({ purchases: valid });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });

  try {
    const body = await req.json();
    const data = schema.parse(body);

    const result = await purchaseTemplate(user.id, data.templateId, data.type);

    if (user.whatsappOptIn) {
      await notifyPurchase(user.phone, result.template.name, data.type);
    }

    return NextResponse.json({
      success: true,
      purchase: result.purchase,
      newBalance: result.user.credits,
      message:
        data.type === "TEMPORARY"
          ? "Accès temporaire activé pour 24 heures."
          : "Template ajouté définitivement à votre bibliothèque.",
    });
  } catch (error: any) {
    const msg = error?.message || "Erreur lors de l'achat";
    const status = msg.includes("Solde") ? 402 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
