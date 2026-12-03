import Link from "next/link";
import { HeaderAccountNav } from "./HeaderAccountNav";

export function Header() {
  return (
    <header className="bg-archive-950 text-white sticky top-0 z-50 border-b border-archive-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <Link href="/" className="flex items-center gap-2">
            <span className="text-2xl font-serif tracking-tight">LES ARCHIVES</span>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm">
            <Link href="/templates" className="hover:text-gold-400 transition">
              Templates
            </Link>
            <Link href="/categories" className="hover:text-gold-400 transition">
              Catégories
            </Link>
            <Link href="/tarifs" className="hover:text-gold-400 transition">
              Tarifs
            </Link>
          </nav>

          <div className="flex items-center gap-3">
            <HeaderAccountNav />
          </div>
        </div>
      </div>
    </header>
  );
}
