import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getActiveVipSiteBySlug } from "@/lib/vip";
import { VipHeader } from "@/components/VipHeader";

export const dynamic = "force-dynamic";

export default async function VipSupportPage({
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
    <div className="min-h-screen bg-archive-50 flex flex-col">
      <VipHeader
        siteName={site.name}
        slug={site.slug}
        identifier={user.identifier}
        firstName={user.firstName}
      />
      <main className="max-w-xl mx-auto px-4 py-10 flex-1">
        <h2 className="text-xl font-serif text-archive-950 mb-2">Contacter le support</h2>
        <p className="text-sm text-archive-600 mb-6">
          Votre espace VIP n&apos;inclut pas de portefeuille ni d&apos;achats. Pour une question
          technique ou un problème de document, écrivez-nous.
        </p>
        <div className="card p-6 space-y-4 text-sm">
          <p>
            <span className="text-archive-500">Compte</span>
            <br />
            <span className="font-mono font-medium">{user.identifier}</span> — {user.firstName}{" "}
            {user.lastName}
          </p>
          <p>
            <span className="text-archive-500">Espace</span>
            <br />
            {site.name}
          </p>
          <a
            href="https://t.me/LesArchivesNoonBot"
            target="_blank"
            rel="noreferrer"
            className="btn-primary inline-flex"
          >
            Ouvrir le support Telegram
          </a>
          <p className="text-xs text-archive-500">
            Indiquez votre identifiant <span className="font-mono">{user.identifier}</span> dans
            votre message.
          </p>
        </div>
        <Link href={`/v/${site.slug}/templates`} className="btn-back mt-6 inline-flex">
          ← Retour aux documents
        </Link>
      </main>
    </div>
  );
}
