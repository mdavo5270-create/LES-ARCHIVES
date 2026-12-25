import { redirect, notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getActiveVipSiteBySlug } from "@/lib/vip";
import { VipHeader } from "@/components/VipHeader";
import { VipPasswordForm } from "./VipPasswordForm";

export const dynamic = "force-dynamic";

export default async function VipParametresPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const site = await getActiveVipSiteBySlug(slug);
  if (!site) notFound();

  const user = await getCurrentUser();
  if (!user || user.vipSiteId !== site.id) {
    redirect(`/v/${site.slug}`);
  }

  return (
    <div className="min-h-screen bg-archive-50">
      <VipHeader
        siteName={site.name}
        slug={site.slug}
        identifier={user.identifier}
        firstName={user.firstName}
      />
      <main className="max-w-lg mx-auto px-4 py-8 space-y-6">
        <div>
          <h2 className="text-lg font-serif text-archive-950">Paramètres</h2>
          <p className="text-sm text-archive-600 mt-1">
            Compte <span className="font-mono">{user.identifier}</span> — {user.firstName}{" "}
            {user.lastName}
          </p>
        </div>
        <div className="card p-5 bg-white space-y-3">
          <h3 className="font-medium text-archive-900">Changer le mot de passe</h3>
          <p className="text-xs text-archive-500">
            Minimum 8 caractères, au moins une lettre et un chiffre.
          </p>
          <VipPasswordForm />
        </div>
      </main>
    </div>
  );
}
