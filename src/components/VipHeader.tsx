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
  return (
    <header className="bg-archive-950 text-white px-4 py-4" role="banner">
      <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-widest text-gold-400">Espace VIP</p>
          <h1 className="font-serif text-xl">{siteName}</h1>
        </div>
        <nav className="flex flex-wrap items-center gap-4 text-sm text-archive-200" aria-label="VIP">
          <Link href={`/v/${slug}/templates`} className="hover:text-white">
            Documents
          </Link>
          <Link href={`/v/${slug}/support`} className="hover:text-white">
            Support
          </Link>
          <span className="text-archive-400">
            {firstName} · <span className="font-mono text-xs">{identifier}</span>
          </span>
          <VipLogoutButton slug={slug} />
        </nav>
      </div>
    </header>
  );
}
