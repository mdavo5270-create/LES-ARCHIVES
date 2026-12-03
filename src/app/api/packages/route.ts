import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getAllowCustomRecharge,
  getFcfaPerCredit,
  getPaymentInstructions,
} from "@/lib/settings";

export async function GET() {
  const [packages, paymentInstructions, fcfaPerCredit, allowCustomRecharge] =
    await Promise.all([
      prisma.creditPackage.findMany({
        where: { isActive: true },
        orderBy: { order: "asc" },
      }),
      getPaymentInstructions(),
      getFcfaPerCredit(),
      getAllowCustomRecharge(),
    ]);
  return NextResponse.json({
    packages,
    paymentInstructions,
    fcfaPerCredit,
    allowCustomRecharge,
  });
}
