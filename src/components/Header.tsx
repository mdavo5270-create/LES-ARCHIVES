import Link from "next/link";
import { Bell } from "lucide-react";
import { getCurrentUser, getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { LogoutButton } from "./LogoutButton";

export async function Header() {
  const session = await getSession();
  const [user, unreadCount] = session
    ? await Promise.all([
        getCurrentUser(),
        prisma.notification
          .count({
            where: { userId: session.userId, isRead: false },
          })
          .catch(() => 0),
      ])
    : [null, 0];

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
            {user && (
              <Link href="/mon-compte/favoris" className="hover:text-gold-400 transition">
                Favoris
              </Link>
            )}
          </nav>

          <div className="flex items-center gap-3">
            {user ? (
              <>
                <Link
                  href="/mon-compte/notifications"
                  className="relative p-1.5 text-archive-200 hover:text-gold-400 transition"
                  title="Notifications"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 bg-gold-500 text-white text-[10px] font-bold rounded-full min-w-[16px] h-4 px-1 flex items-center justify-center">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                </Link>
                <Link
                  href="/mon-compte"
                  className="text-sm hover:text-gold-400 transition"
                >
                  {user.firstName} · {user.credits} cr.
                </Link>
                <LogoutButton />
              </>
            ) : (
              <>
                <Link
                  href="/connexion"
                  className="text-sm hover:text-gold-400 transition"
                >
                  Connexion
                </Link>
                <Link href="/inscription" className="btn-gold text-sm py-1.5 px-4">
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
