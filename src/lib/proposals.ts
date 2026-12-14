import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSetting, setSetting } from "@/lib/settings";
import { createNotification } from "@/lib/notifications";

const KEY = "document_proposals";
export const PROPOSAL_REWARD_CREDITS = 100;

export type ProposalStatus = "PENDING" | "ACCEPTED" | "REJECTED";

export type DocumentProposal = {
  id: string;
  userId: string;
  identifier: string;
  author: string;
  title: string;
  description: string;
  fileKey: string;
  fileName: string;
  status: ProposalStatus;
  templateId?: string;
  createdAt: string;
  decidedAt?: string;
};

async function readAll(): Promise<DocumentProposal[]> {
  const raw = await getSetting<unknown>(KEY, []);
  if (!Array.isArray(raw)) return [];
  return raw.filter((x): x is DocumentProposal => {
    if (!x || typeof x !== "object") return false;
    const o = x as DocumentProposal;
    return typeof o.id === "string" && typeof o.userId === "string" && typeof o.title === "string";
  });
}

async function writeAll(list: DocumentProposal[]) {
  await setSetting(KEY, list as unknown as Prisma.InputJsonValue);
}

export async function listProposals(): Promise<DocumentProposal[]> {
  const all = await readAll();
  return all.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export async function listUserProposals(userId: string) {
  return (await listProposals()).filter((p) => p.userId === userId);
}

export async function addProposal(
  input: Omit<DocumentProposal, "status" | "createdAt" | "decidedAt" | "templateId">
) {
  const all = await readAll();
  const pending = all.filter((p) => p.userId === input.userId && p.status === "PENDING").length;
  if (pending >= 5) {
    throw new Error("Vous avez déjà 5 propositions en attente. Attendez une réponse avant d'en envoyer une autre.");
  }
  const row: DocumentProposal = {
    ...input,
    status: "PENDING",
    createdAt: new Date().toISOString(),
  };
  all.push(row);
  await writeAll(all.slice(-400));
  return row;
}

export async function getProposal(id: string) {
  return (await readAll()).find((p) => p.id === id) || null;
}

export async function rejectProposal(id: string, adminId: string) {
  const all = await readAll();
  const row = all.find((p) => p.id === id);
  if (!row) throw new Error("Proposition introuvable");
  if (row.status !== "PENDING") throw new Error("Cette proposition a déjà été traitée");
  row.status = "REJECTED";
  row.decidedAt = new Date().toISOString();
  await writeAll(all);
  await prisma.auditLog.create({
    data: {
      userId: adminId,
      action: "PROPOSAL_REJECTED",
      entity: "DocumentProposal",
      entityId: id,
      details: { title: row.title, author: row.identifier },
    },
  });
  await createNotification(row.userId, {
    type: "SYSTEM",
    title: "Proposition non retenue",
    message: `Votre document « ${row.title} » n'a pas été retenu pour le catalogue.`,
    forceTelegram: true,
  });
  return row;
}

/** Publie le modèle déjà créé par l'admin, verse 100 crédits et ouvre l'accès définitif gratuit. */
export async function acceptProposal(id: string, templateId: string, adminId: string) {
  const template = await prisma.template.findUnique({ where: { id: templateId } });
  if (!template) throw new Error("Template introuvable. Créez d'abord le modèle dans la bibliothèque.");

  const all = await readAll();
  const row = all.find((p) => p.id === id);
  if (!row) throw new Error("Proposition introuvable");
  if (row.status !== "PENDING") throw new Error("Cette proposition a déjà été traitée");

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: row.userId },
      data: { credits: { increment: PROPOSAL_REWARD_CREDITS } },
    });
    const already = await tx.purchase.findFirst({
      where: { userId: row.userId, templateId, type: "PERMANENT", isActive: true },
    });
    if (!already) {
      await tx.purchase.create({
        data: {
          userId: row.userId,
          templateId,
          type: "PERMANENT",
          creditsSpent: 0,
          isActive: true,
        },
      });
    }
    await tx.auditLog.create({
      data: {
        userId: adminId,
        action: "PROPOSAL_ACCEPTED",
        entity: "DocumentProposal",
        entityId: id,
        details: {
          title: row.title,
          author: row.identifier,
          templateId,
          reward: PROPOSAL_REWARD_CREDITS,
        },
      },
    });
  });

  row.status = "ACCEPTED";
  row.templateId = templateId;
  row.decidedAt = new Date().toISOString();
  await writeAll(all);

  await createNotification(row.userId, {
    type: "SYSTEM",
    title: "Votre document est au catalogue",
    message: `« ${template.name} » est publié. Vous recevez ${PROPOSAL_REWARD_CREDITS} crédits, et ce document est gratuit pour vous (accès définitif).`,
    link: `/editeur/${template.slug}`,
    forceTelegram: true,
  });
  return row;
}
