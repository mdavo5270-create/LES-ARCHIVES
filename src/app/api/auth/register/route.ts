import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  generatePassword,
  generateUniqueIdentifier,
  hashPassword,
  createSession,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { notifyAccountCreated } from "@/lib/whatsapp";

const schema = z.object({
  firstName: z.string().min(2).max(50),
  lastName: z.string().min(2).max(50),
  phone: z.string().min(8).max(20),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const data = schema.parse(body);

    // Normaliser le téléphone
    const phone = data.phone.replace(/\s+/g, "").trim();

    const existing = await prisma.user.findUnique({ where: { phone } });
    if (existing) {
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

    // Créer la session
    await createSession(user.id, user.identifier, user.role);

    // Notification WhatsApp (ne pas envoyer le mot de passe en clair de préférence)
    if (user.whatsappOptIn) {
      await notifyAccountCreated(user.phone, user.identifier, user.firstName);
    }

    return NextResponse.json({
      success: true,
      user: {
        identifier: user.identifier,
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone,
      },
      // On renvoie le mot de passe UNE SEULE FOIS à la création
      password: plainPassword,
      message:
        "Votre identifiant et votre mot de passe sont vos clés d'accès à LES ARCHIVES. Veuillez les conserver dans un endroit sûr.",
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Données invalides", details: error.errors },
        { status: 400 }
      );
    }
    console.error("[Register]", error);
    return NextResponse.json(
      { error: "Erreur lors de la création du compte" },
      { status: 500 }
    );
  }
}
