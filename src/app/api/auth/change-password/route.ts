import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, hashPassword, verifyPassword } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createNotification } from "@/lib/notifications";

const schema = z.object({
  currentPassword: z.string().min(6),
  newPassword: z.string().min(8).max(100),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });

  try {
    const body = await req.json();
    const data = schema.parse(body);

    const full = await prisma.user.findUnique({ where: { id: user.id } });
    if (!full) return NextResponse.json({ error: "Introuvable" }, { status: 404 });

    const ok = await verifyPassword(data.currentPassword, full.passwordHash);
    if (!ok) {
      return NextResponse.json(
        { error: "Mot de passe actuel incorrect." },
        { status: 400 }
      );
    }

    const passwordHash = await hashPassword(data.newPassword);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    await createNotification(user.id, {
      type: "SYSTEM",
      title: "Mot de passe modifié",
      message: "Votre mot de passe LES ARCHIVES vient d'être modifié avec succès.",
      forceTelegram: true,
    });

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Le nouveau mot de passe doit contenir au moins 8 caractères." },
        { status: 400 }
      );
    }
    return NextResponse.json({ error: "Erreur" }, { status: 500 });
  }
}
