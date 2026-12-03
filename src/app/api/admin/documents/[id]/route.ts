import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createNotification } from "@/lib/notifications";

const schema = z.object({
  status: z.enum(["GENERATED", "FLAGGED", "ARCHIVED"]),
  flagReason: z.string().max(300).nullable().optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdminPermission("documents.manage");
  if (!admin) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });

  const { id } = await params;
  try {
    const body = await req.json();
    const data = schema.parse(body);

    const updated = await prisma.generatedDocument.update({
      where: { id },
      data: {
        status: data.status,
        flagReason: data.flagReason ?? null,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: admin.id,
        action: "DOCUMENT_STATUS_UPDATED",
        entity: "GeneratedDocument",
        entityId: id,
        details: data,
      },
    });

    if (data.status === "FLAGGED") {
      await createNotification(updated.userId, {
        type: "SYSTEM",
        title: "Document signalé",
        message: `Votre document « ${updated.title} » a été signalé pour vérification.${
          data.flagReason ? ` Motif : ${data.flagReason}` : ""
        }`,
        link: "/mon-compte/documents",
        forceTelegram: true,
      });
    } else if (data.status === "GENERATED") {
      await createNotification(updated.userId, {
        type: "SYSTEM",
        title: "Document rétabli",
        message: `Le signalement sur votre document « ${updated.title} » a été levé.`,
        link: "/mon-compte/documents",
      });
    }

    return NextResponse.json({ success: true, document: updated });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Erreur";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
