import crypto from "crypto";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { prisma } from "./prisma";
import { AdminRole, UserRole } from "@prisma/client";
import { AdminPermission, hasAdminPermission } from "./permissions";

const JWT_SECRET = new TextEncoder().encode(
  process.env.NEXTAUTH_SECRET || "fallback-secret-change-me"
);

export const USER_COOKIE_NAME = "archives_session";
export const ADMIN_COOKIE_NAME = "archives_admin_session";
const USER_SESSION_DURATION = 60 * 60 * 24 * 7; // 7 jours
const ADMIN_SESSION_DURATION = 60 * 60 * 8; // 8 heures max
export const ADMIN_INACTIVITY_LIMIT_MS = 30 * 60 * 1000; // 30 minutes d'inactivité

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function generatePassword(length = 12): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  let result = "";
  for (let i = 0; i < length; i++) {
    result += chars.charAt(crypto.randomInt(0, chars.length));
  }
  return result;
}

/**
 * Format compact sur 10 caractères : XXXXXXXXXX (ex: ARC8492015)
 */
export async function generateUniqueIdentifier(prefix = "ARC"): Promise<string> {
  const cleanPrefix = prefix.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3) || "ARC";
  const digitsLen = 10 - cleanPrefix.length;
  const max = Math.pow(10, digitsLen);

  let attempts = 0;
  while (attempts < 30) {
    const num = crypto.randomInt(0, max);
    const identifier = `${cleanPrefix}${String(num).padStart(digitsLen, "0")}`;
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

export interface AdminSessionPayload {
  userId: string;
  identifier: string;
  role: UserRole;
  adminRole: AdminRole;
  lastActivity: number;
  exp: number;
}

export async function createSession(userId: string, identifier: string, role: UserRole) {
  const token = await new SignJWT({ userId, identifier, role })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${USER_SESSION_DURATION}s`)
    .sign(JWT_SECRET);

  const cookieStore = await cookies();
  cookieStore.set(USER_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: USER_SESSION_DURATION,
    path: "/",
  });

  return token;
}

export async function createAdminSession(
  userId: string,
  identifier: string,
  adminRole: AdminRole
) {
  const lastActivity = Date.now();
  const token = await new SignJWT({
    userId,
    identifier,
    role: "ADMIN",
    adminRole,
    lastActivity,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${ADMIN_SESSION_DURATION}s`)
    .sign(JWT_SECRET);

  const cookieStore = await cookies();
  cookieStore.set(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: ADMIN_SESSION_DURATION,
    path: "/",
  });

  return token;
}

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(USER_COOKIE_NAME)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}

export async function getAdminSession(): Promise<AdminSessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    const parsed = payload as unknown as AdminSessionPayload;
    if (parsed.role !== "ADMIN") return null;
    if (
      parsed.lastActivity &&
      Date.now() - parsed.lastActivity > ADMIN_INACTIVITY_LIMIT_MS
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function destroySession() {
  const cookieStore = await cookies();
  cookieStore.delete(USER_COOKIE_NAME);
}

export async function destroyAdminSession() {
  const cookieStore = await cookies();
  cookieStore.delete(ADMIN_COOKIE_NAME);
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
      telegramChatId: true,
      telegramEnabled: true,
      isBlocked: true,
      createdAt: true,
    },
  });

  if (!user || user.isBlocked) return null;
  return user;
}

export async function getCurrentAdmin() {
  const session = await getAdminSession();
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
      adminRole: true,
      permissions: true,
      twoFactorEnabled: true,
      isBlocked: true,
      lastLoginAt: true,
      createdAt: true,
    },
  });

  if (!user || user.isBlocked || user.role !== "ADMIN") return null;
  return {
    ...user,
    adminRole: user.adminRole ?? ("ADMIN" as AdminRole),
  };
}

export async function requireAdmin() {
  return getCurrentAdmin();
}

export async function requireAdminPermission(permission: AdminPermission) {
  const admin = await getCurrentAdmin();
  if (!admin) return null;
  if (!hasAdminPermission(admin, permission)) return null;
  return admin;
}
