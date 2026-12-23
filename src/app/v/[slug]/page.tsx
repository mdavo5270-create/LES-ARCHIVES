import { notFound } from "next/navigation";
import { getActiveVipSiteBySlug } from "@/lib/vip";
import { VipLoginForm } from "./VipLoginForm";

export const dynamic = "force-dynamic";

export default async function VipLoginPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const site = await getActiveVipSiteBySlug(slug);
  if (!site) notFound();

  return (
    <div className="min-h-screen bg-archive-50 flex items-center justify-center px-4">
      <div className="w-full max-w-md card p-8 shadow-md">
        <p className="text-xs uppercase tracking-widest text-gold-600 font-semibold mb-1">
          Espace VIP
        </p>
        <h1 className="text-2xl font-serif text-archive-950 mb-1">{site.name}</h1>
        <p className="text-sm text-archive-600 mb-6">
          Accès réservé. Utilisez l&apos;identifiant et le mot de passe fournis par
          l&apos;administration. Aucune inscription, aucun paiement.
        </p>
        <VipLoginForm slug={site.slug} />
      </div>
    </div>
  );
}
