import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getFcfaPerCredit } from "@/lib/settings";
import { TarificationClient } from "./TarificationClient";

export default async function AdminTarificationPage() {
  const admin = await requireAdminPermission("finances.manage");
  if (!admin) redirect("/vault-9k4m7x2p8q3z");

  const [packages, rate] = await Promise.all([
    prisma.creditPackage.findMany({
      orderBy: [{ order: "asc" }, { amountFcfa: "asc" }],
    }),
    getFcfaPerCredit(),
  ]);

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-serif">Tarification &amp; packs de crédits</h1>
          <p className="text-sm text-archive-500">
            Taux de conversion libre actuel : 1 crédit = {rate} FCFA (modifiable dans{" "}
            <Link href="/vault-9k4m7x2p8q3z/parametres" className="underline">
              Paramètres
            </Link>
            ).
          </p>
        </div>
      </div>
      <TarificationClient initialPackages={packages} />
    </div>
  );
}
