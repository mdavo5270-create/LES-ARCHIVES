import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";

export async function Header() {
  const user = await getCurrentUser();

  return (
    <header className="bg-archive-950 text-white sticky top-0 z-50">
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
            {user ? (
              <>
                <Link
                  href="/mon-compte"
                  className="text-sm hover:text-gold-400 transition"
                >
                  {user.firstName} · {user.credits} crédits
                </Link>
                {user.role === "ADMIN" && (
                  <Link
                    href="/admin"
                    className="text-xs bg-gold-500 text-white px-2 py-1 rounded"
                  >
                    Admin
                  </Link>
                )}
                <form action="/api/auth/logout" method="POST">
                  <button
                    type="submit"
                    className="text-sm text-archive-300 hover:text-white"
                  >
                    Déconnexion
                  </button>
                </form>
              </>
            ) : (
              <>
                <Link
                  href="/connexion"
                  className="text-sm hover:text-gold-400 transition"
                >
                  Connexion
                </Link>
                <Link href="/inscription" className="btn-gold text-sm py-1.5 px-3">
                  Créer mon compte
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
