import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { jwtVerify } from "jose";

const JWT_SECRET = new TextEncoder().encode(
  process.env.NEXTAUTH_SECRET || "fallback-secret-change-me"
);

const publicPaths = ["/", "/templates", "/categories", "/tarifs", "/inscription", "/connexion", "/recuperation"];
const authPaths = ["/inscription", "/connexion", "/recuperation"];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get("archives_session")?.value;

  let session: { role?: string } | null = null;
  if (token) {
    try {
      const { payload } = await jwtVerify(token, JWT_SECRET);
      session = payload as { role?: string };
    } catch {
      // token invalide
    }
  }

  // Rediriger les utilisateurs connectés loin des pages auth
  if (session && authPaths.some((p) => pathname.startsWith(p))) {
    return NextResponse.redirect(new URL("/mon-compte", request.url));
  }

  // Protéger l'espace utilisateur
  if (pathname.startsWith("/mon-compte") || pathname.startsWith("/editeur")) {
    if (!session) {
      return NextResponse.redirect(new URL("/connexion", request.url));
    }
  }

  // Protéger l'admin
  if (pathname.startsWith("/admin")) {
    if (!session || session.role !== "ADMIN") {
      return NextResponse.redirect(new URL("/connexion", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/mon-compte/:path*",
    "/editeur/:path*",
    "/admin/:path*",
    "/inscription",
    "/connexion",
    "/recuperation",
  ],
};
