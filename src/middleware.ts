import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { jwtVerify, SignJWT } from "jose";
import { getJwtKey, JWT_AUDIENCE } from "@/lib/jwt-secret";
import { getClientIp } from "@/lib/client-ip";

const ADMIN_BASE = "/vault-9k4m7x2p8q3z";
const ADMIN_API = "/api/admin";
const ADMIN_INACTIVITY_MS = 30 * 60 * 1000;
const ADMIN_ABSOLUTE_MS = 8 * 60 * 60 * 1000;
const ADMIN_COOKIE = "archives_admin_session";
const USER_COOKIE = "archives_session";

// Routes d'authentification admin accessibles sans session (le contrôle d'IP s'applique quand même)
const ADMIN_API_PUBLIC = [`${ADMIN_API}/auth/login`, `${ADMIN_API}/auth/recover`, `${ADMIN_API}/auth/logout`];

function ipAllowed(request: NextRequest): boolean {
  const allowedIpsRaw = process.env.ADMIN_ALLOWED_IPS?.trim();
  if (!allowedIpsRaw) return process.env.NODE_ENV !== "production";
  const allowed = allowedIpsRaw.split(",").map((s) => s.trim()).filter(Boolean);
  if (allowed.length === 0) return process.env.NODE_ENV !== "production";
  const ip = getClientIp(request.headers);
  return ip !== "unknown" && allowed.includes(ip);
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

/** Vérifie le cookie admin ; retourne les claims ou null (jeton absent, invalide, expiré ou inactif). */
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

/** Renouvelle l'activité SANS prolonger la durée absolue de la session. */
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

  // --- API d'administration : contrôle d'IP + session valide (sauf routes d'authentification)
  if (pathname.startsWith(ADMIN_API)) {
    if (!ipAllowed(request)) {
      return NextResponse.json({ error: "Accès IP non autorisé" }, { status: 403 });
    }
    if (ADMIN_API_PUBLIC.includes(pathname)) return NextResponse.next();

    const claims = await readAdmin(request);
    if (!claims) {
      return NextResponse.json({ error: "Session expirée" }, { status: 401 });
    }
    // Pas de renouvellement sur /auth/ping ici : la route s'en charge elle-même.
    const res = NextResponse.next();
    await refreshCookie(res, claims);
    return res;
  }

  // --- Pages d'administration (URL secrète)
  if (pathname.startsWith(ADMIN_BASE)) {
    if (!ipAllowed(request)) {
      return new NextResponse("Accès IP non autorisé", { status: 403 });
    }

    if (
      pathname.startsWith(`${ADMIN_BASE}/connexion`) ||
      pathname.startsWith(`${ADMIN_BASE}/recuperation`)
    ) {
      return NextResponse.next();
    }

    const claims = await readAdmin(request);
    if (!claims) {
      const hadCookie = Boolean(request.cookies.get(ADMIN_COOKIE)?.value);
      const url = new URL(`${ADMIN_BASE}/connexion${hadCookie ? "?expired=1" : ""}`, request.url);
      const res = NextResponse.redirect(url);
      if (hadCookie) res.cookies.delete(ADMIN_COOKIE);
      return res;
    }

    const response = NextResponse.next();
    await refreshCookie(response, claims);
    return response;
  }

  // --- Espace utilisateur public
  if (pathname.startsWith("/mon-compte") || pathname.startsWith("/editeur")) {
    const token = request.cookies.get(USER_COOKIE)?.value;
    if (!token) {
      return NextResponse.redirect(new URL("/connexion", request.url));
    }
    try {
      await jwtVerify(token, getJwtKey("user"), { audience: JWT_AUDIENCE.user });
    } catch {
      return NextResponse.redirect(new URL("/connexion", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/mon-compte/:path*",
    "/editeur/:path*",
    "/vault-9k4m7x2p8q3z/:path*",
    "/api/admin/:path*",
  ],
};
