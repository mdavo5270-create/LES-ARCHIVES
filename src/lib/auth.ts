import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { prisma } from "./prisma";
import { UserRole } from "@prisma/client";

const JWT_SECRET = new TextEncoder().encode(
  process.env.NEXTAUTH_SECRET || "fallback-secret-change-me"
);

const COOKIE_NAME = "archives_session";
const SESSION_DURATION = 60 * 60 * 24 * 7; // 7 jours

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function generatePassword(length = 12): string {
  const chars =
    "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  let result = "";
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

export async function generateUniqueIdentifier(): Promise<string> {
  const year = new Date().getFullYear();
  let attempts = 0;
  while (attempts < 20) {
    const num = Math.floor(Math.random() * 90000) + 10000; // 10000-99999
    const identifier = `ARCH-${year}-${String(num).padStart(5, "0")}`;
    const exists = await prisma.user.findUnique({ where: { identifier } });
    if (!exists) return identifier;
    attempts++;
  }
  throw new Error("Impossible de générer un identifiant unique");
}

export interface SessionPayload {
  userId: string;
  identifier: string;
  role: UserRole;
  exp: number;
}

export async function createSession(userId: string, identifier: string, role: UserRole) {
  const token = await new SignJWT({ userId, identifier, role })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DURATION}s`)
    .sign(JWT_SECRET);

  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: SESSION_DURATION,
    path: "/",
  });

  return token;
}

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}

export async function destroySession() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export async function requireAuth(roles?: UserRole[]) {
  const session = await getSession();
  if (!session) {
    throw new Error("Non authentifié");
  }
  if (roles && !roles.includes(session.role)) {
    throw new Error("Accès refusé");
  }
  return session;
}

export async function getCurrentUser() {
  const session = await getSession();
  if (!session) return null;

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      identifier: true,
      firstName: true,
      lastName: true,
      phone: true,
      role: true,
      credits: true,
      totalRecharged: true,
      totalSpent: true,
      isBlocked: true,
      whatsappOptIn: true,
      createdAt: true,
    },
  });

  if (!user || user.isBlocked) return null;
  return user;
}
