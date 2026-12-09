import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  generatePassword,
  generateUniqueIdentifier,
  hashPassword,
  createSession,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { normalizePhone } from "@/lib/utils";
import { getClientIp } from "@/lib/client-ip";
import { rateLimit, TOO_MANY } from "@/lib/rate-limit";
import { escapeHtml } from "@/lib/html";
import { createNotification, notifyAdminsTelegram } from "@/lib/notifications";
import { accountClosedMessage, isPhoneBanned, isUserClosed } from "@/lib/account-ban";

const schema = z.object({
  firstName: z.string().min(2).max(50),
  lastName: z.string().min(2).max(50),
  phone: z.string().min(8).max(20),
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req.headers);
  if (ip === "unknown" && process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Adresse IP client indisponible" }, { status: 503 });
  }
  if (!(await rateLimit("register", ip, 5, 60 * 60 * 1000))) {
    return NextResponse.json(TOO_MANY, { status: 429 });
  }

  try {
    const body = await req.json();
    const data = schema.parse(body);
    const phone = normalizePhone(data.phone);

    if (await isPhoneBanned(phone)) {
      return NextResponse.json({ error: accountClosedMessage() }, { status: 403 });
    }

    const existing = await prisma.user.findUnique({ where: { phone } });
    if (existing) {
      if (existing.isBlocked && (await isUserClosed(existing.id))) {
        return NextResponse.json({ error: accountClosedMessage() }, { status: 403 });
      }
      return NextResponse.json(
        { error: "Ce numéro de téléphone est déjà associé à un compte." },
        { status: 409 }
      );
    }

    const identifier = await generateUniqueIdentifier();
    const plainPassword = generatePassword(12);
    const passwordHash = await hashPassword(plainPassword);

    const user = await prisma.user.create({
      data: {
        identifier,
        firstName: data.firstName.trim(),
        lastName: data.lastName.trim(),
        phone,
        passwordHash,
        role: "USER",
        credits: 0,
      },
    });

    await createSession(user.id, user.identifier, user.role);

    await createNotification(user.id, {
      type: "SYSTEM",
      title: "Bienvenue sur LES ARCHIVES",
      message: `Votre compte (${user.identifier}) est prêt. Rechargez votre portefeuille pour accéder aux templates.`,
      link: "/mon-compte/recharger",
    });

    await notifyAdminsTelegram(
      `👤 <b>Nouvelle inscription</b>\nNom : ${escapeHtml(user.firstName)} ${escapeHtml(user.lastName)}\nID : <code>${escapeHtml(user.identifier)}</code>\nTél : ${escapeHtml(user.phone)}`
    );

    return NextResponse.json({
      success: true,
      user: {
        identifier: user.identifier,
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone,
      },
      password: plainPassword,
      message:
        "Votre identifiant et votre mot de passe sont vos clés d'accès à LES ARCHIVES. Veuillez les conserver dans un endroit sûr.",
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Données invalides" }, { status: 400 });
    }
    console.error("[Register]", error);
    return NextResponse.json(
      { error: "Erreur lors de la création du compte" },
      { status: 500 }
    );
  }
}
