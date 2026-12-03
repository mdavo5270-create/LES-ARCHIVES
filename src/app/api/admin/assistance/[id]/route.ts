import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminPermission, generatePassword, hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createNotification } from "@/lib/notifications";
import { getTelegramConfig, sendTelegramMessage } from "@/lib/telegram";

const patchSchema = z.object({
  status: z.enum(["OPEN", "IN_PROGRESS", "WAITING", "RESOLVED", "CLOSED"]).optional(),
  adminNote: z.string().max(1000).optional(),
  resetUserPassword: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdminPermission("support.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const { id } = await params;
  const reqRecord = await prisma.assistanceRequest.findUnique({
    where: { id },
    include: { user: true },
  });
  if (!reqRecord) {
    return NextResponse.json({ error: "Demande introuvable" }, { status: 404 });
  }

  try {
    const body = await req.json();
    const data = patchSchema.parse(body);

    let newPassword: string | undefined;
    let matchedUser = reqRecord.user;

    if (!matchedUser && reqRecord.phone) {
      matchedUser = await prisma.user.findUnique({ where: { phone: reqRecord.phone } });
    }

    if (data.resetUserPassword) {
      if (!matchedUser) {
        return NextResponse.json(
          { error: "Aucun compte utilisateur ne correspond à ce numéro de téléphone." },
          { status: 404 }
        );
      }

      newPassword = generatePassword(12);
      const passwordHash = await hashPassword(newPassword);

      await prisma.user.update({
        where: { id: matchedUser.id },
        data: { passwordHash },
      });

      await prisma.auditLog.create({
        data: {
          userId: admin.id,
          action: "ASSISTANCE_PASSWORD_RESET",
          entity: "AssistanceRequest",
          entityId: id,
          details: {
            targetUserId: matchedUser.id,
            identifier: matchedUser.identifier,
          },
        },
      });

      await createNotification(matchedUser.id, {
        type: "ASSISTANCE",
        title: "Récupération de compte traitée",
        message:
          "Votre demande d'assistance a été traitée et vos nouveaux accès ont été générés par notre service client.",
      });

      if (matchedUser.telegramChatId && matchedUser.telegramEnabled) {
        const tg = await getTelegramConfig();
        if (tg.enabled && tg.autoNotifySupport) {
          await sendTelegramMessage({
            chatId: matchedUser.telegramChatId,
            userId: matchedUser.id,
            sentById: admin.id,
            message: `<b>LES ARCHIVES — Support</b>\nVotre demande de récupération de compte a été traitée. Contactez notre support pour recevoir votre nouveau mot de passe en toute sécurité.`,
          });
        }
      }
    }

    const nextStatus = data.resetUserPassword
      ? "RESOLVED"
      : data.status ?? reqRecord.status;

    const updated = await prisma.assistanceRequest.update({
      where: { id },
      data: {
        userId: matchedUser?.id ?? reqRecord.userId,
        status: nextStatus,
        adminNote:
          data.adminNote !== undefined ? data.adminNote.trim() : reqRecord.adminNote,
        resolvedAt:
          nextStatus === "RESOLVED" || nextStatus === "CLOSED"
            ? new Date()
            : null,
      },
    });

    if (matchedUser && !data.resetUserPassword) {
      const statusText: Record<string, string> = {
        OPEN: "Nouveau",
        IN_PROGRESS: "En cours de traitement",
        WAITING: "En attente de votre retour",
        RESOLVED: "Résolu",
        CLOSED: "Fermé",
      };
      await createNotification(matchedUser.id, {
        type: "ASSISTANCE",
        title: "Mise à jour de votre demande support",
        message: `Statut : ${statusText[nextStatus] || nextStatus}.${
          updated.adminNote ? ` Réponse : ${updated.adminNote}` : ""
        }`,
        link: "/mon-compte/support",
      });
    }

    return NextResponse.json({
      success: true,
      request: updated,
      ...(newPassword && matchedUser
        ? {
            credentials: {
              identifier: matchedUser.identifier,
              newPassword,
              phone: matchedUser.phone,
            },
          }
        : {}),
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Erreur";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
