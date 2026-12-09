"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { HeaderAccountNav } from "./HeaderAccountNav";

const NAV = [
  { href: "/templates", label: "Catalogue" },
  { href: "/categories", label: "Catégories" },
  { href: "/tarifs", label: "Tarifs & crédits" },
];

export function Header() {
  const [open, setOpen] = useState(false);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header
      className="bg-archive-950 text-white sticky top-0 z-50 border-b border-archive-800"
      role="banner"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <Link
            href="/"
            className="flex items-center gap-2.5 shrink-0 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold-400"
            aria-label="LES ARCHIVES — Accueil"
          >
            <span
              aria-hidden
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-gold-400/70 text-gold-400"
            >
              <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none">
                <rect
                  x="7"
                  y="6"
                  width="18"
                  height="20"
                  rx="2"
                  stroke="currentColor"
                  strokeWidth="1.6"
                />
                <path
                  d="M11 12h10M11 16h10M11 20h6"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            <span className="text-xl sm:text-2xl font-serif tracking-tight">
              LES ARCHIVES
            </span>
          </Link>

          <nav
            className="hidden md:flex items-center gap-6 text-sm"
            aria-label="Navigation principale"
          >
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="hover:text-gold-400 transition rounded-sm"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-3">
              <HeaderAccountNav />
            </div>
            <button
              type="button"
              className="md:hidden p-2.5 rounded-lg hover:bg-archive-800 min-h-[44px] min-w-[44px] inline-flex items-center justify-center"
              aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
              aria-expanded={open}
              aria-controls={menuId}
              onClick={() => setOpen((v) => !v)}
            >
              {open ? <X className="w-5 h-5" aria-hidden /> : <Menu className="w-5 h-5" aria-hidden />}
            </button>
          </div>
        </div>
      </div>

      {open && (
        <div
          id={menuId}
          className="md:hidden border-t border-archive-800 bg-archive-950 px-4 py-4 space-y-1"
          role="navigation"
          aria-label="Menu mobile"
        >
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="block py-3 px-2 text-sm hover:text-gold-400 rounded-lg hover:bg-archive-900 min-h-[44px]"
              onClick={() => setOpen(false)}
            >
              {item.label}
            </Link>
          ))}
          <div className="pt-3 border-t border-archive-800 flex flex-wrap gap-3 items-center">
            <HeaderAccountNav />
          </div>
        </div>
      )}
    </header>
  );
}
