import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { jwtVerify, SignJWT } from "jose";

const JWT_SECRET = new TextEncoder().encode(
  process.env.NEXTAUTH_SECRET || "fallback-secret-change-me"
);

const ADMIN_BASE = "/vault-9k4m7x2p8q3z";
const ADMIN_INACTIVITY_MS = 30 * 60 * 1000;
const ADMIN_COOKIE = "archives_admin_session";
const USER_COOKIE = "archives_session";

function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "";
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Protection stricte de l'espace administration indépendant (URL secrète)
  if (pathname.startsWith(ADMIN_BASE)) {
    const allowedIpsRaw = process.env.ADMIN_ALLOWED_IPS?.trim();
    if (allowedIpsRaw) {
      const allowed = allowedIpsRaw.split(",").map((s) => s.trim()).filter(Boolean);
      const clientIp = getClientIp(request);
      if (allowed.length > 0 && !allowed.includes(clientIp)) {
        return new NextResponse("Accès IP non autorisé", { status: 403 });
      }
    }

    if (
      pathname.startsWith(`${ADMIN_BASE}/connexion`) ||
      pathname.startsWith(`${ADMIN_BASE}/recuperation`)
    ) {
      return NextResponse.next();
    }

    const adminToken = request.cookies.get(ADMIN_COOKIE)?.value;
    if (!adminToken) {
      return NextResponse.redirect(new URL(`${ADMIN_BASE}/connexion`, request.url));
    }

    try {
      const { payload } = await jwtVerify(adminToken, JWT_SECRET);
      const p = payload as {
        userId?: string;
        identifier?: string;
        role?: string;
        adminRole?: string;
        lastActivity?: number;
      };
      if (p.role !== "ADMIN") {
        return NextResponse.redirect(new URL(`${ADMIN_BASE}/connexion`, request.url));
      }
      if (p.lastActivity && Date.now() - p.lastActivity > ADMIN_INACTIVITY_MS) {
        const res = NextResponse.redirect(
          new URL(`${ADMIN_BASE}/connexion?expired=1`, request.url)
        );
        res.cookies.delete(ADMIN_COOKIE);
        return res;
      }

      const refreshed = await new SignJWT({
        userId: p.userId,
        identifier: p.identifier,
        role: "ADMIN",
        adminRole: p.adminRole || "ADMIN",
        lastActivity: Date.now(),
      })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt()
        .setExpirationTime("8h")
        .sign(JWT_SECRET);

      const response = NextResponse.next();
      response.cookies.set(ADMIN_COOKIE, refreshed, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 60 * 60 * 8,
        path: "/",
      });
      return response;
    } catch {
      const res = NextResponse.redirect(new URL(`${ADMIN_BASE}/connexion`, request.url));
      res.cookies.delete(ADMIN_COOKIE);
      return res;
    }
  }

  // Protection de l'espace utilisateur public
  if (pathname.startsWith("/mon-compte") || pathname.startsWith("/editeur")) {
    const token = request.cookies.get(USER_COOKIE)?.value;
    if (!token) {
      return NextResponse.redirect(new URL("/connexion", request.url));
    }
    try {
      await jwtVerify(token, JWT_SECRET);
    } catch {
      return NextResponse.redirect(new URL("/connexion", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/mon-compte/:path*", "/editeur/:path*", "/vault-9k4m7x2p8q3z/:path*"],
};
