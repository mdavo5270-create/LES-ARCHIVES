"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  FileText,
  FolderOpen,
  Wallet,
  CreditCard,
  ArrowLeftRight,
  Tags,
  ShoppingBag,
  BarChart3,
  FileCheck,
  Send,
  Megaphone,
  LifeBuoy,
  ShieldCheck,
  KeyRound,
  Activity,
  Settings,
  Database,
  LogOut,
  Menu,
  X,
} from "lucide-react";

interface AdminInfo {
  identifier: string;
  firstName: string;
  lastName: string;
  adminRoleLabel: string;
  panelTitle: string;
  homeHref: string;
  twoFactorEnabled: boolean;
  permissions: string[];
}

interface NavGroup {
  title: string;
  items: {
    href: string;
    label: string;
    perm?: string;
    icon: React.ComponentType<{ className?: string }>;
  }[];
}

/** href dynamique pour le tableau de bord (remplacé par homeHref du rôle). */
const DASHBOARD_HREF_PLACEHOLDER = "__HOME__";

const NAV_GROUPS: NavGroup[] = [
  {
    title: "Général",
    items: [
      { href: DASHBOARD_HREF_PLACEHOLDER, label: "Tableau de bord", perm: "dashboard.view", icon: LayoutDashboard },
    ],
  },
  {
    title: "Utilisateurs",
    items: [
      { href: "/vault-9k4m7x2p8q3z/utilisateurs", label: "Liste des utilisateurs", perm: "users.view", icon: Users },
      { href: "/vault-9k4m7x2p8q3z/vip-sites", label: "Sites VIP", perm: "vip.manage", icon: ShieldCheck },
      { href: "/vault-9k4m7x2p8q3z/utilisateurs?status=blocked", label: "Comptes bloqués", perm: "users.view", icon: Users },
    ],
  },
  {
    title: "Bibliothèque",
    items: [
      { href: "/vault-9k4m7x2p8q3z/templates", label: "Tous les templates", perm: "templates.view", icon: FileText },
      { href: "/vault-9k4m7x2p8q3z/templates/nouveau", label: "Ajouter un template", perm: "templates.manage", icon: FileText },
      { href: "/vault-9k4m7x2p8q3z/categories", label: "Catégories", perm: "categories.manage", icon: FolderOpen },
      { href: "/vault-9k4m7x2p8q3z/propositions", label: "Propositions", perm: "templates.manage", icon: FileText },
    ],
  },
  {
    title: "Finances",
    items: [
      { href: "/vault-9k4m7x2p8q3z/finances/portefeuilles", label: "Portefeuilles", perm: "finances.view", icon: Wallet },
      { href: "/vault-9k4m7x2p8q3z/recharges", label: "Recharges", perm: "finances.view", icon: CreditCard },
      { href: "/vault-9k4m7x2p8q3z/transactions", label: "Transactions", perm: "finances.view", icon: ArrowLeftRight },
      { href: "/vault-9k4m7x2p8q3z/tarification", label: "Tarification", perm: "finances.manage", icon: Tags },
    ],
  },
  {
    title: "Commercial",
    items: [
      { href: "/vault-9k4m7x2p8q3z/achats?type=TEMPORARY", label: "Achats limités", perm: "commercial.view", icon: ShoppingBag },
      { href: "/vault-9k4m7x2p8q3z/achats?type=PERMANENT", label: "Achats définitifs", perm: "commercial.view", icon: ShoppingBag },
      { href: "/vault-9k4m7x2p8q3z/commercial", label: "Statistiques de vente", perm: "commercial.view", icon: BarChart3 },
    ],
  },
  {
    title: "Documents",
    items: [
      { href: "/vault-9k4m7x2p8q3z/documents", label: "Documents générés", perm: "documents.view", icon: FileCheck },
    ],
  },
  {
    title: "Communication",
    items: [
      { href: "/vault-9k4m7x2p8q3z/communication/telegram", label: "Telegram", perm: "communication.manage", icon: Send },
      { href: "/vault-9k4m7x2p8q3z/communication/annonces", label: "Annonces & Notifs", perm: "communication.manage", icon: Megaphone },
    ],
  },
  {
    title: "Support",
    items: [
      { href: "/vault-9k4m7x2p8q3z/assistance", label: "Demandes clients", perm: "support.view", icon: LifeBuoy },
      { href: "/vault-9k4m7x2p8q3z/assistance?category=ACCOUNT_RECOVERY", label: "Récupération comptes", perm: "support.view", icon: KeyRound },
    ],
  },
  {
    title: "Administration",
    items: [
      { href: "/vault-9k4m7x2p8q3z/administration/administrateurs", label: "Administrateurs & Rôles", perm: "admins.manage", icon: ShieldCheck },
      { href: "/vault-9k4m7x2p8q3z/administration/journaux", label: "Journaux d'activité", perm: "audit.view", icon: Activity },
      { href: "/vault-9k4m7x2p8q3z/administration/securite", label: "Sécurité & 2FA", icon: KeyRound },
    ],
  },
  {
    title: "Paramètres",
    items: [
      { href: "/vault-9k4m7x2p8q3z/parametres", label: "Configuration générale", perm: "settings.manage", icon: Settings },
      { href: "/vault-9k4m7x2p8q3z/parametres/stockage", label: "Stockage & Sauvegardes", perm: "backups.manage", icon: Database },
    ],
  },
];

const INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000;

export function AdminShell({
  admin,
  children,
}: {
  admin: AdminInfo;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const lastActivityRef = useRef<number>(Date.now());
  const permSet = new Set(admin.permissions);
  const navId = useId();
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  async function logout(expired = false) {
    await fetch("/api/admin/auth/logout", { method: "POST" }).catch(() => null);
    router.push(
      expired
        ? "/vault-9k4m7x2p8q3z/connexion?expired=1"
        : "/vault-9k4m7x2p8q3z/connexion"
    );
    router.refresh();
  }

  useEffect(() => {
    const touch = () => {
      lastActivityRef.current = Date.now();
    };
    const events = ["mousemove", "mousedown", "keydown", "touchstart", "scroll"] as const;
    events.forEach((ev) => window.addEventListener(ev, touch, { passive: true }));

    const interval = setInterval(() => {
      if (Date.now() - lastActivityRef.current > INACTIVITY_TIMEOUT_MS) {
        logout(true);
      }
    }, 60_000);

    const pingInterval = setInterval(() => {
      if (Date.now() - lastActivityRef.current < 5 * 60 * 1000) {
        fetch("/api/admin/auth/ping", { method: "POST" }).catch(() => null);
      }
    }, 4 * 60 * 1000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, touch));
      clearInterval(interval);
      clearInterval(pingInterval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!sidebarOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSidebarOpen(false);
    };
    document.addEventListener("keydown", onKey);
    // Focus close button when drawer opens
    closeBtnRef.current?.focus();
    // Prevent body scroll on mobile drawer
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [sidebarOpen]);

  const homeHref = admin.homeHref || "/vault-9k4m7x2p8q3z";
  const panelTitle = admin.panelTitle || "Console Administration";

  function renderSidebar(mobile: boolean) {
    return (
      <div
        className="flex flex-col h-full bg-slate-950 text-slate-200 w-64 shrink-0 border-r border-slate-800"
        id={mobile ? navId : undefined}
      >
        <div className="px-5 py-5 border-b border-slate-800">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="font-serif text-lg tracking-wide text-white">LES ARCHIVES</p>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-amber-400 whitespace-nowrap">
                {panelTitle}
              </p>
            </div>
            {mobile && (
              <button
                ref={closeBtnRef}
                type="button"
                className="lg:hidden text-slate-400 hover:text-white p-2 rounded-lg min-h-[44px] min-w-[44px] inline-flex items-center justify-center"
                onClick={() => setSidebarOpen(false)}
                aria-label="Fermer le menu"
              >
                <X className="w-5 h-5" aria-hidden />
              </button>
            )}
          </div>
        </div>

        <nav
          className="flex-1 overflow-y-auto px-3 py-4 space-y-5"
          aria-label="Navigation administration"
        >
          {NAV_GROUPS.map((group) => {
            const visibleItems = group.items.filter(
              (i) => !i.perm || permSet.has(i.perm)
            );
            if (visibleItems.length === 0) return null;

            return (
              <div key={group.title}>
                <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  {group.title}
                </p>
                <ul className="space-y-0.5">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const resolvedHref =
                      item.href === DASHBOARD_HREF_PLACEHOLDER ? homeHref : item.href;
                    const baseHref = resolvedHref.split("?")[0];
                    const active =
                      baseHref === homeHref || baseHref === "/vault-9k4m7x2p8q3z"
                        ? pathname === baseHref || pathname === homeHref
                        : pathname === baseHref || pathname.startsWith(baseHref + "/");
                    return (
                      <li key={item.href}>
                        <Link
                          href={resolvedHref}
                          onClick={() => setSidebarOpen(false)}
                          aria-current={active ? "page" : undefined}
                          className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium transition min-h-[40px] ${
                            active
                              ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                              : "text-slate-300 hover:bg-slate-900 hover:text-white border border-transparent"
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" aria-hidden />
                          <span className="truncate">{item.label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 bg-slate-900/60">
          <p className="text-xs font-medium text-white truncate">
            {admin.firstName} {admin.lastName}
          </p>
          <p className="text-[11px] font-mono text-slate-400">{admin.identifier}</p>
          <div className="flex items-center justify-between mt-2 gap-2">
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300">
              {admin.adminRoleLabel}
            </span>
            <button
              type="button"
              onClick={() => logout(false)}
              className="text-xs text-slate-400 hover:text-red-400 inline-flex items-center gap-1 min-h-[36px] px-2 rounded-lg"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden /> Quitter
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-slate-100 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:sticky lg:top-0 lg:h-screen" aria-label="Menu latéral">
        {renderSidebar(false)}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex" role="dialog" aria-modal="true" aria-label="Menu administration">
          <button
            type="button"
            className="fixed inset-0 bg-black/60"
            aria-label="Fermer le menu"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="relative z-10 flex h-full shadow-2xl">{renderSidebar(true)}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header
          className="bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 h-14 flex items-center justify-between sticky top-0 z-30"
          role="banner"
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-700 min-h-[44px] min-w-[44px] inline-flex items-center justify-center"
              aria-label="Ouvrir le menu"
              aria-expanded={sidebarOpen}
              aria-controls={navId}
            >
              <Menu className="w-5 h-5" aria-hidden />
            </button>
            <span className="text-sm font-medium text-slate-600 truncate">
              {panelTitle} — LES ARCHIVES
            </span>
          </div>
          <div className="flex items-center gap-2 sm:gap-3 text-xs shrink-0">
            <Link
              href="/vault-9k4m7x2p8q3z/administration/securite"
              className={`px-2.5 py-1.5 rounded-full font-medium min-h-[36px] inline-flex items-center ${
                admin.twoFactorEnabled
                  ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                  : "bg-amber-50 text-amber-900 border border-amber-200"
              }`}
            >
              {admin.twoFactorEnabled ? "2FA active" : "2FA désactivée"}
            </Link>
            <button
              type="button"
              onClick={() => logout(false)}
              className="rounded-full border border-slate-300 px-3.5 py-1.5 text-slate-700 hover:bg-red-50 hover:text-red-700 hover:border-red-200 font-medium hidden sm:inline-flex transition-colors min-h-[36px] items-center"
            >
              Déconnexion
            </button>
          </div>
        </header>

        <main
          id="contenu-principal"
          className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto"
          tabIndex={-1}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
