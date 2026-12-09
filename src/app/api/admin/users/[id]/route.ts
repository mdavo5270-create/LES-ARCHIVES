import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  requireAdminPermission,
  generatePassword,
  hashPassword,
  revokeUserSessions,
} from "@/lib/auth";
import { adminAdjustCredits } from "@/lib/credits";
import { prisma } from "@/lib/prisma";
import { createNotification } from "@/lib/notifications";
import { normalizePhone } from "@/lib/utils";
import { banIdentity, isPhoneBanned, isUserClosed } from "@/lib/account-ban";

const patchSchema = z.object({
  action: z.enum(["TOGGLE_BLOCK", "ADJUST_CREDITS", "RESET_PASSWORD", "UPDATE_PROFILE", "CLOSE_FOREVER"]),
  isBlocked: z.boolean().optional(),
  adjustMode: z.enum(["CREDIT", "DEBIT"]).optional(),
  amount: z.number().int().positive().max(1_000_000).optional(),
  reason: z.string().max(300).optional(),
  firstName: z.string().min(2).max(60).optional(),
  lastName: z.string().min(2).max(60).optional(),
  phone: z.string().min(8).max(25).optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdminPermission("users.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const { id } = await params;
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) return NextResponse.json({ error: "Utilisateur introuvable" }, { status: 404 });

  try {
    const body = await req.json();
    const data = patchSchema.parse(body);

    const closed = await isUserClosed(target.id);

    if (data.action === "CLOSE_FOREVER") {
      if (target.role === "ADMIN") {
        return NextResponse.json(
          { error: "Un compte administrateur ne se supprime pas ici." },
          { status: 400 }
        );
      }
      if (target.id === admin.id) {
        return NextResponse.json(
          { error: "Vous ne pouvez pas supprimer votre propre compte." },
          { status: 400 }
        );
      }
      if (closed) {
        return NextResponse.json({ success: true, closed: true });
      }
      const deadHash = await hashPassword(generatePassword(32));
      await prisma.user.update({
        where: { id },
        data: {
          isBlocked: true,
          passwordHash: deadHash,
          telegramChatId: null,
          telegramEnabled: false,
          tokenVersion: { increment: 1 },
        },
      });
      await banIdentity(target.id, target.phone);
      await revokeUserSessions(id);
      await prisma.auditLog.create({
        data: {
          userId: admin.id,
          action: "USER_CLOSED_FOREVER",
          entity: "User",
          entityId: id,
          details: { identifier: target.identifier, phone: target.phone },
        },
      });
      return NextResponse.json({ success: true, closed: true });
    }

    if (closed && (data.action === "TOGGLE_BLOCK" || data.action === "UPDATE_PROFILE" || data.action === "RESET_PASSWORD")) {
      return NextResponse.json(
        { error: "Compte supprimé définitivement. Le numéro reste interdit, y compris pour une nouvelle inscription." },
        { status: 403 }
      );
    }

    if (data.action === "UPDATE_PROFILE") {
      const nextPhone = data.phone ? normalizePhone(data.phone) : target.phone;
      if (await isPhoneBanned(nextPhone) && nextPhone !== target.phone) {
        return NextResponse.json(
          { error: "Ce numéro est définitivement interdit." },
          { status: 403 }
        );
      }
      if (nextPhone !== target.phone) {
        const dup = await prisma.user.findUnique({ where: { phone: nextPhone } });
        if (dup) {
          return NextResponse.json(
            { error: "Ce numéro de téléphone est déjà utilisé par un autre compte." },
            { status: 409 }
          );
        }
      }
      const updated = await prisma.user.update({
        where: { id },
        data: {
          firstName: data.firstName?.trim() || target.firstName,
          lastName: data.lastName?.trim() || target.lastName,
          phone: nextPhone,
        },
      });
      await prisma.auditLog.create({
        data: {
          userId: admin.id,
          action: "USER_PROFILE_UPDATED",
          entity: "User",
          entityId: id,
          details: {
            firstName: updated.firstName,
            lastName: updated.lastName,
            phone: updated.phone,
          },
        },
      });
      await createNotification(id, {
        type: "SYSTEM",
        title: "Profil mis à jour",
        message: "Vos informations personnelles ont été mises à jour par l'administration.",
        link: "/mon-compte",
      });
      return NextResponse.json({ success: true, user: updated });
    }

    if (data.action === "TOGGLE_BLOCK") {
      if (target.id === admin.id) {
        return NextResponse.json(
          { error: "Vous ne pouvez pas bloquer votre propre compte." },
          { status: 400 }
        );
      }
      const nextBlocked = data.isBlocked ?? !target.isBlocked;
      await prisma.user.update({
        where: { id },
        data: { isBlocked: nextBlocked },
      });
      await prisma.auditLog.create({
        data: {
          userId: admin.id,
          action: nextBlocked ? "USER_BLOCKED" : "USER_UNBLOCKED",
          entity: "User",
          entityId: id,
          details: { identifier: target.identifier },
        },
      });
      await createNotification(id, {
        type: "SYSTEM",
        title: nextBlocked ? "Compte bloqué" : "Compte réactivé",
        message: nextBlocked
          ? "Votre compte LES ARCHIVES a été bloqué par l'administration. Contactez le support pour plus d'informations."
          : "Bonne nouvelle : votre compte LES ARCHIVES a été débloqué et réactivé par l'administration.",
        forceTelegram: true,
      });
      return NextResponse.json({ success: true, isBlocked: nextBlocked });
    }

    if (data.action === "ADJUST_CREDITS") {
      const financeAdmin = await requireAdminPermission("finances.manage");
      if (!financeAdmin) {
        return NextResponse.json({ error: "Permission finances requise" }, { status: 403 });
      }
      if (target.id === admin.id) {
        return NextResponse.json(
          { error: "Vous ne pouvez pas ajuster votre propre portefeuille." },
          { status: 400 }
        );
      }
      if (!data.adjustMode || !data.amount || !data.reason?.trim()) {
        return NextResponse.json(
          { error: "Type, montant positif et justification sont requis." },
          { status: 400 }
        );
      }
      const updated = await adminAdjustCredits(
        admin.id,
        id,
        data.amount,
        data.adjustMode,
        data.reason
      );
      return NextResponse.json({ success: true, credits: updated.credits });
    }

    if (data.action === "RESET_PASSWORD") {
      const newPassword = generatePassword(12);
      const passwordHash = await hashPassword(newPassword);
      await prisma.user.update({
        where: { id },
        data: { passwordHash },
      });
      await revokeUserSessions(id);
      await prisma.auditLog.create({
        data: {
          userId: admin.id,
          action: "USER_PASSWORD_RESET",
          entity: "User",
          entityId: id,
          details: { identifier: target.identifier },
        },
      });
      await createNotification(id, {
        type: "ASSISTANCE",
        title: "Mot de passe réinitialisé",
        message:
          "Votre mot de passe a été réinitialisé par l'administration. Utilisez vos nouveaux accès transmis par notre équipe.",
        forceTelegram: true,
      });
      return NextResponse.json({
        success: true,
        identifier: target.identifier,
        newPassword,
      });
    }

    return NextResponse.json({ error: "Action inconnue" }, { status: 400 });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Erreur";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
