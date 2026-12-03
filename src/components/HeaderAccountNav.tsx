"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell } from "lucide-react";
import { LogoutButton } from "./LogoutButton";

type Account = { firstName: string; credits: number };

export function HeaderAccountNav() {
  const pathname = usePathname();
  const [account, setAccount] = useState<Account | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        setAccount(data?.user ?? null);
        setUnreadCount(Number(data?.unreadCount) || 0);
      })
      .catch(() => {
        if (active) setAccount(null);
      })
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [pathname]);

  if (!loaded) return <div aria-hidden="true" className="h-8 w-28" />;

  if (!account) {
    return (
      <>
        <Link href="/connexion" className="text-sm hover:text-gold-400 transition">
          Connexion
        </Link>
        <Link href="/inscription" className="btn-gold text-sm py-1.5 px-4">
          Créer mon compte
        </Link>
      </>
    );
  }

  return (
    <>
      <Link href="/mon-compte/favoris" className="hidden md:inline-flex text-sm hover:text-gold-400 transition">
        Favoris
      </Link>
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
      <Link href="/mon-compte" className="text-sm hover:text-gold-400 transition">
        {account.firstName} · {account.credits} cr.
      </Link>
      <LogoutButton />
    </>
  );
}
