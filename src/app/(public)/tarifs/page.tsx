import { prisma } from "@/lib/prisma";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function TarifsPage() {
  const packages = await prisma.creditPackage.findMany({
    where: { isActive: true },
    orderBy: { order: "asc" },
  });

  return (
    <div className="max-w-3xl mx-auto px-4 py-12">
      <h1 className="text-3xl font-serif text-center mb-2">Tarifs des crédits</h1>
      <p className="text-center text-archive-600 mb-10">
        Les crédits n'expirent jamais. Utilisez-les pour acheter des accès temporaires
        ou définitifs aux templates.
      </p>

      <div className="space-y-3 mb-10">
        {packages.map((pkg) => (
          <div
            key={pkg.id}
            className="card p-5 flex items-center justify-between"
          >
            <div>
              <p className="text-xl font-semibold">{pkg.credits} crédits</p>
              <p className="text-sm text-archive-500">
                ≈ {(pkg.amountFcfa / pkg.credits).toFixed(0)} FCFA / crédit
              </p>
            </div>
            <p className="text-lg font-medium">
              {pkg.amountFcfa.toLocaleString("fr-FR")} FCFA
            </p>
          </div>
        ))}
        {packages.length === 0 && (
          <p className="text-center text-archive-500">
            Les packs seront bientôt disponibles.
          </p>
        )}
      </div>

      <div className="text-center">
        <Link href="/inscription" className="btn-primary">
          Créer un compte pour recharger
        </Link>
      </div>
    </div>
  );
}
