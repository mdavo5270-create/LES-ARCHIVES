import Link from "next/link";
import { VipLogoutButton } from "@/app/v/[slug]/VipLogoutButton";

export function VipHeader({
  siteName,
  slug,
  identifier,
  firstName,
}: {
  siteName: string;
  slug: string;
  identifier: string;
  firstName: string;
}) {
  const linkClass =
    "inline-flex items-center min-h-[40px] px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 font-medium text-sm";

  return (
    <header className="bg-archive-950 text-white px-4 py-4" role="banner">
      <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-widest text-gold-400">Espace VIP</p>
          <h1 className="font-serif text-xl">{siteName}</h1>
        </div>
        <nav className="flex flex-wrap items-center gap-2" aria-label="Navigation VIP">
          <Link href={`/v/${slug}/templates`} className={linkClass}>
            Modèles
          </Link>
          <Link href={`/v/${slug}/documents`} className={linkClass}>
            Mes documents
          </Link>
          <Link href={`/v/${slug}/parametres`} className={linkClass}>
            Paramètres
          </Link>
          <Link href={`/v/${slug}/support`} className={linkClass}>
            Support
          </Link>
          <span className="text-archive-300 text-xs px-2 hidden sm:inline">
            {firstName} · <span className="font-mono">{identifier}</span>
          </span>
          <VipLogoutButton slug={slug} />
        </nav>
      </div>
    </header>
  );
}
