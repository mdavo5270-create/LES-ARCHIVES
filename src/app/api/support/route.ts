import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserIncludingBlocked } from "@/lib/auth";
import { isUserClosed, accountClosedMessage } from "@/lib/account-ban";
import { prisma } from "@/lib/prisma";
import { rateLimit, TOO_MANY } from "@/lib/rate-limit";

const schema = z.object({
  category: z.enum([
    "ACCOUNT_RECOVERY",
    "PAYMENT_ISSUE",
    "PDF_ISSUE",
    "COMPLAINT",
    "GENERAL",
  ]),
  message: z.string().min(5).max(2000),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUserIncludingBlocked();
  if (!user) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  if (await isUserClosed(user.id)) {
    return NextResponse.json({ error: accountClosedMessage() }, { status: 403 });
  }
  if (!(await rateLimit("support", user.id, 10, 60 * 60 * 1000))) {
    return NextResponse.json(TOO_MANY, { status: 429 });
  }

  try {
    const body = await req.json();
    const data = schema.parse(body);

    const ticket = await prisma.assistanceRequest.create({
      data: {
        userId: user.id,
        category: data.category,
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone,
        message: data.message.trim(),
        status: "OPEN",
      },
    });

    return NextResponse.json({ success: true, ticket });
  } catch {
    return NextResponse.json({ error: "Données invalides" }, { status: 400 });
  }
}
