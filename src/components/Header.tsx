"use client";

import { useState } from "react";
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

  return (
    <header className="bg-archive-950 text-white sticky top-0 z-50 border-b border-archive-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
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

          <nav className="hidden md:flex items-center gap-6 text-sm">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="hover:text-gold-400 transition"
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
              className="md:hidden p-2 rounded-lg hover:bg-archive-800"
              aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
              onClick={() => setOpen((v) => !v)}
            >
              {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {open && (
        <div className="md:hidden border-t border-archive-800 bg-archive-950 px-4 py-4 space-y-3">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="block py-2 text-sm hover:text-gold-400"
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
