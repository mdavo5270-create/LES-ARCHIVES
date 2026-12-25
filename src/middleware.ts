import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { jwtVerify, SignJWT } from "jose";
import { getJwtKey, JWT_AUDIENCE } from "@/lib/jwt-secret";
import { getClientIp } from "@/lib/client-ip";
import { getEffectiveAdminIpsEdge } from "@/lib/admin-ips-edge";
import { getAdminHome, isAdminPathAllowed } from "@/lib/admin-routes";

const ADMIN_BASE = "/vault-9k4m7x2p8q3z";
const ADMIN_API = "/api/admin";
const ADMIN_INACTIVITY_MS = 30 * 60 * 1000;
const ADMIN_ABSOLUTE_MS = 8 * 60 * 60 * 1000;
const ADMIN_COOKIE = "archives_admin_session";
const USER_COOKIE = "archives_session";

const ADMIN_API_PUBLIC = [`${ADMIN_API}/auth/login`, `${ADMIN_API}/auth/recover`, `${ADMIN_API}/auth/logout`];

async function ipAllowed(request: NextRequest): Promise<boolean> {
  const allowed = await getEffectiveAdminIpsEdge();
  // Liste vide = pas de filtre IP (évite le deadlock en production)
  if (allowed.length === 0) return true;
  const ip = getClientIp(request.headers);
  return ip !== "unknown" && allowed.includes(ip);
}

function isAdminAuthOpenPath(pathname: string): boolean {
  if (
    pathname === `${ADMIN_API}/auth/login` ||
    pathname === `${ADMIN_API}/auth/recover` ||
    pathname === `${ADMIN_API}/auth/logout`
  ) {
    return true;
  }
  if (
    pathname === `${ADMIN_BASE}/connexion` ||
    pathname.startsWith(`${ADMIN_BASE}/connexion/`) ||
    pathname === `${ADMIN_BASE}/recuperation` ||
    pathname.startsWith(`${ADMIN_BASE}/recuperation/`)
  ) {
    return true;
  }
  return false;
}

function ipForbiddenResponse(request: NextRequest, asJson: boolean) {
  const ip = getClientIp(request.headers);
  const body =
    "Accès IP non autorisé.\n\n" +
    `IP détectée : ${ip}\n\n` +
    "Autorise cette IP via le bot Telegram @LesArchivesAdminBot :\n" +
    `/ip add ${ip}\n\n` +
    "Puis recharge cette page.";
  if (asJson) {
    return NextResponse.json(
      {
        error: "Accès IP non autorisé",
        clientIp: ip,
        hint: `Sur @LesArchivesAdminBot envoie : /ip add ${ip}`,
      },
      { status: 403 }
    );
  }
  return new NextResponse(body, {
    status: 403,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

type AdminClaims = {
  userId?: string;
  identifier?: string;
  role?: string;
  adminRole?: string;
  lastActivity?: number;
  sessionStart?: number;
  tv?: number;
};

async function readAdmin(request: NextRequest): Promise<AdminClaims | null> {
  const token = request.cookies.get(ADMIN_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getJwtKey("admin"), {
      audience: JWT_AUDIENCE.admin,
    });
    const p = payload as AdminClaims;
    if (p.role !== "ADMIN") return null;
    if (typeof p.lastActivity !== "number" || typeof p.sessionStart !== "number") return null;
    const now = Date.now();
    if (now - p.lastActivity > ADMIN_INACTIVITY_MS) return null;
    if (now - p.sessionStart > ADMIN_ABSOLUTE_MS) return null;
    return p;
  } catch {
    return null;
  }
}

async function refreshCookie(response: NextResponse, p: AdminClaims) {
  const remaining = Math.floor((ADMIN_ABSOLUTE_MS - (Date.now() - (p.sessionStart as number))) / 1000);
  const refreshed = await new SignJWT({
    userId: p.userId,
    identifier: p.identifier,
    role: "ADMIN",
    adminRole: p.adminRole || "ADMIN",
    lastActivity: Date.now(),
    sessionStart: p.sessionStart,
    tv: p.tv ?? 0,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(JWT_AUDIENCE.admin)
    .setIssuedAt()
    .setExpirationTime(Math.max(60, remaining) + "s")
    .sign(getJwtKey("admin"));

  response.cookies.set(ADMIN_COOKIE, refreshed, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: Math.max(60, remaining),
    path: "/",
  });
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith(ADMIN_API)) {
    // Login / recover / logout restent accessibles même hors liste IP
    // (sinon impossible d'obtenir le 2FA Telegram ni d'autoriser une nouvelle IP).
    if (ADMIN_API_PUBLIC.includes(pathname) || isAdminAuthOpenPath(pathname)) {
      return NextResponse.next();
    }

    const claims = await readAdmin(request);
    if (!claims) {
      // Sans session : l'IP doit être autorisée pour même tenter d'autres routes API
      if (!(await ipAllowed(request))) {
        return ipForbiddenResponse(request, true);
      }
      return NextResponse.json({ error: "Session expirée" }, { status: 401 });
    }
    // Session admin valide (2FA déjà passée) : ne plus bloquer sur l'IP

    const res = NextResponse.next();
    await refreshCookie(res, claims);
    return res;
  }

  if (pathname.startsWith(ADMIN_BASE)) {
    if (isAdminAuthOpenPath(pathname)) {
      return NextResponse.next();
    }

    const claims = await readAdmin(request);
    if (!claims) {
      // Toujours renvoyer vers la connexion (plus de mur 403 opaque).
      // La 2FA Telegram + le mot de passe restent obligatoires.
      const hadCookie = Boolean(request.cookies.get(ADMIN_COOKIE)?.value);
      const url = new URL(`${ADMIN_BASE}/connexion${hadCookie ? "?expired=1" : ""}`, request.url);
      const res = NextResponse.redirect(url);
      if (hadCookie) res.cookies.delete(ADMIN_COOKIE);
      return res;
    }
    // Session valide (mot de passe + 2FA) : accès même si l'IP change

    // Isolation par rôle : finance / contenu / support ne voient pas la console super-admin
    if (!isAdminPathAllowed(pathname, claims.adminRole)) {
      return NextResponse.redirect(new URL(getAdminHome(claims.adminRole), request.url));
    }

    const response = NextResponse.next();
    await refreshCookie(response, claims);
    return response;
  }

  // ——— Sessions utilisateur / VIP ———
  const userToken = request.cookies.get(USER_COOKIE)?.value;
  let vipSlug: string | undefined;
  let hasUserSession = false;
  if (userToken) {
    try {
      const { payload } = await jwtVerify(userToken, getJwtKey("user"), {
        audience: JWT_AUDIENCE.user,
      });
      hasUserSession = true;
      if (typeof (payload as { vipSlug?: string }).vipSlug === "string") {
        vipSlug = (payload as { vipSlug: string }).vipSlug;
      }
    } catch {
      hasUserSession = false;
    }
  }

  // Compte VIP : interdit d'accéder à l'espace public (catalogue payant, mon-compte, etc.)
  // Les assets statiques (/templates/*.svg, images, etc.) doivent rester accessibles
  // sinon les vignettes et logos PDF cassent (redirigés vers la page HTML VIP).
  if (vipSlug) {
    const vipHome = `/v/${vipSlug}/templates`;
    const isStaticAsset =
      /\.(svg|png|jpe?g|gif|webp|ico|woff2?|ttf|css|js|map|txt|xml|webmanifest)$/i.test(
        pathname
      ) ||
      pathname.startsWith("/templates/wu/") ||
      pathname.startsWith("/templates/bcp");
    const allowed =
      isStaticAsset ||
      pathname.startsWith(`/v/${vipSlug}`) ||
      pathname.startsWith("/editeur") ||
      pathname.startsWith("/api/") ||
      pathname.startsWith("/_next") ||
      pathname === "/favicon.ico" ||
      pathname === "/favicon.svg";
    if (!allowed) {
      return NextResponse.redirect(new URL(vipHome, request.url));
    }
    // /v/autre-slug → renvoyer vers son propre espace (pas les fichiers)
    if (
      pathname.startsWith("/v/") &&
      !pathname.startsWith(`/v/${vipSlug}`) &&
      !isStaticAsset
    ) {
      return NextResponse.redirect(new URL(vipHome, request.url));
    }
  }

  const needsAuth =
    pathname.startsWith("/mon-compte") ||
    pathname.startsWith("/editeur") ||
    /^\/v\/[^/]+\/(templates|support|documents|parametres)/.test(pathname);

  if (needsAuth) {
    if (!hasUserSession) {
      if (pathname.startsWith("/v/")) {
        const parts = pathname.split("/");
        const slug = parts[2];
        return NextResponse.redirect(new URL(slug ? `/v/${slug}` : "/connexion", request.url));
      }
      return NextResponse.redirect(new URL("/connexion", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/templates/:path*",
    "/categories/:path*",
    "/tarifs/:path*",
    "/connexion",
    "/inscription",
    "/mon-compte/:path*",
    "/editeur/:path*",
    "/v/:path*",
    "/vault-9k4m7x2p8q3z/:path*",
    "/api/admin/:path*",
  ],
};
