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
        <nav
          className="flex flex-wrap items-center gap-2 text-sm"
          aria-label="Navigation VIP"
        >
          <Link
            href={`/v/${slug}/templates`}
            className="inline-flex items-center min-h-[40px] px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 font-medium"
          >
            Documents
          </Link>
          <Link
            href={`/v/${slug}/support`}
            className="inline-flex items-center min-h-[40px] px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 font-medium"
          >
            Support
          </Link>
          <span className="text-archive-300 text-xs px-2">
            {firstName} · <span className="font-mono">{identifier}</span>
          </span>
          <VipLogoutButton slug={slug} />
        </nav>
      </div>
    </header>
  );
}
