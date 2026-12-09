import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { normalizePhone } from "@/lib/utils";
import { getClientIp } from "@/lib/client-ip";
import { rateLimit, TOO_MANY } from "@/lib/rate-limit";
import { accountClosedMessage, isPhoneBanned, isUserClosed } from "@/lib/account-ban";

const schema = z.object({
  firstName: z.string().min(2).max(60),
  lastName: z.string().min(2).max(60),
  phone: z.string().min(8).max(25),
  message: z.string().max(1000).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const data = schema.parse(body);

    const phone = normalizePhone(data.phone);

    const ip = getClientIp(req.headers);
    if (ip === "unknown" && process.env.NODE_ENV === "production") {
      return NextResponse.json({ error: "Adresse IP client indisponible" }, { status: 503 });
    }
    if (
      !(await rateLimit("recover-ip", ip, 5, 60 * 60 * 1000)) ||
      !(await rateLimit("recover-phone", phone, 3, 24 * 60 * 60 * 1000))
    ) {
      return NextResponse.json(TOO_MANY, { status: 429 });
    }

    // On cherche éventuellement un utilisateur existant
    if (await isPhoneBanned(phone)) {
      return NextResponse.json({ error: accountClosedMessage() }, { status: 403 });
    }

    const user = await prisma.user.findUnique({ where: { phone } });
    if (user && (await isUserClosed(user.id))) {
      return NextResponse.json({ error: accountClosedMessage() }, { status: 403 });
    }

    await prisma.assistanceRequest.create({
      data: {
        userId: user?.id,
        firstName: data.firstName.trim(),
        lastName: data.lastName.trim(),
        phone,
        message:
          data.message ||
          "Demande de récupération de compte / accès perdu.",
        status: "OPEN",
      },
    });

    return NextResponse.json({
      success: true,
      message:
        "Votre demande a été transmise au service client. Nous vous recontacterons rapidement.",
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Données invalides" }, { status: 400 });
    }
    console.error("[Recover]", error);
    return NextResponse.json(
      { error: "Erreur lors de l'envoi de la demande" },
      { status: 500 }
    );
  }
}
