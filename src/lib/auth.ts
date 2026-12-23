import { cache } from "react";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { prisma } from "./prisma";
import { AdminRole, UserRole } from "@prisma/client";
import { AdminPermission, hasAdminPermission } from "./permissions";

import { getJwtKey, JWT_AUDIENCE } from "./jwt-secret";

export const USER_COOKIE_NAME = "archives_session";
export const ADMIN_COOKIE_NAME = "archives_admin_session";
const USER_SESSION_DURATION = 60 * 60 * 24 * 7;
const ADMIN_SESSION_DURATION = 60 * 60 * 8;
export const ADMIN_INACTIVITY_LIMIT_MS = 30 * 60 * 1000;
export const ADMIN_ABSOLUTE_LIMIT_MS = ADMIN_SESSION_DURATION * 1000;

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function isStrongEnoughPassword(pw: string): boolean {
  return pw.length >= 8 && pw.length <= 100 && /[A-Za-z]/.test(pw) && /\d/.test(pw);
}

export async function revokeUserSessions(userId: string) {
  await prisma.user.update({ where: { id: userId }, data: { tokenVersion: { increment: 1 } } });
}

export function generatePassword(length = 12): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  let result = "";
  for (let i = 0; i < length; i++) {
    result += chars.charAt(crypto.randomInt(0, chars.length));
  }
  return result;
}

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
  /** Présent uniquement pour les sessions VIP */
  vipSiteId?: string;
  vipSlug?: string;
  tv?: number;
  exp: number;
}

export interface AdminSessionPayload {
  userId: string;
  identifier: string;
  role: UserRole;
  adminRole: AdminRole;
  lastActivity: number;
  sessionStart: number;
  tv?: number;
  exp: number;
}

async function currentTokenVersion(userId: string): Promise<number> {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { tokenVersion: true } });
  return u?.tokenVersion ?? 0;
}

export async function createSession(
  userId: string,
  identifier: string,
  role: UserRole,
  opts?: { vipSiteId?: string; vipSlug?: string }
) {
  const tv = await currentTokenVersion(userId);
  const token = await new SignJWT({
    userId,
    identifier,
    role,
    tv,
    ...(opts?.vipSiteId ? { vipSiteId: opts.vipSiteId } : {}),
    ...(opts?.vipSlug ? { vipSlug: opts.vipSlug } : {}),
  })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(JWT_AUDIENCE.user)
    .setIssuedAt()
    .setExpirationTime(`${USER_SESSION_DURATION}s`)
    .sign(getJwtKey("user"));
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
  adminRole: AdminRole,
  sessionStart: number = Date.now()
) {
  const lastActivity = Date.now();
  const tv = await currentTokenVersion(userId);
  const token = await new SignJWT({
    userId,
    identifier,
    role: "ADMIN",
    adminRole,
    lastActivity,
    sessionStart,
    tv,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(JWT_AUDIENCE.admin)
    .setIssuedAt()
    .setExpirationTime(`${ADMIN_SESSION_DURATION}s`)
    .sign(getJwtKey("admin"));
  const cookieStore = await cookies();
  cookieStore.set(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: Math.max(60, ADMIN_SESSION_DURATION - Math.floor((Date.now() - sessionStart) / 1000)),
    path: "/",
  });
  return token;
}

export async function touchAdminSession(session: AdminSessionPayload) {
  return createAdminSession(
    session.userId,
    session.identifier,
    session.adminRole,
    session.sessionStart
  );
}

export const getSession = cache(async (): Promise<SessionPayload | null> => {
  const cookieStore = await cookies();
  const token = cookieStore.get(USER_COOKIE_NAME)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getJwtKey("user"), {
      audience: JWT_AUDIENCE.user,
    });
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
});

export const getAdminSession = cache(async (): Promise<AdminSessionPayload | null> => {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getJwtKey("admin"), {
      audience: JWT_AUDIENCE.admin,
    });
    const parsed = payload as unknown as AdminSessionPayload;
    if (typeof parsed.lastActivity !== "number" || typeof parsed.sessionStart !== "number") {
      return null;
    }
    const now = Date.now();
    if (now - parsed.lastActivity > ADMIN_INACTIVITY_LIMIT_MS) return null;
    if (now - parsed.sessionStart > ADMIN_ABSOLUTE_LIMIT_MS) return null;
    return parsed;
  } catch {
    return null;
  }
});

export async function destroySession() {
  const cookieStore = await cookies();
  cookieStore.delete(USER_COOKIE_NAME);
}

export async function destroyAdminSession() {
  const cookieStore = await cookies();
  cookieStore.delete(ADMIN_COOKIE_NAME);
}

export const getCurrentUser = cache(async () => {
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
      tokenVersion: true,
      createdAt: true,
      vipSiteId: true,
      vipSite: { select: { id: true, name: true, slug: true, isActive: true } },
    },
  });
  if (!user || user.isBlocked) return null;
  if ((session.tv ?? 0) !== user.tokenVersion) return null;
  return user;
});

/** Session valide même si le compte est bloqué (support uniquement). */
export const getCurrentUserIncludingBlocked = cache(async () => {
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
      isBlocked: true,
      tokenVersion: true,
    },
  });
  if (!user) return null;
  if ((session.tv ?? 0) !== user.tokenVersion) return null;
  return user;
});

export const getCurrentAdmin = cache(async () => {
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
      telegramAdminChatId: true,
      isBlocked: true,
      tokenVersion: true,
      lastLoginAt: true,
      createdAt: true,
    },
  });
  if (!user || user.isBlocked || user.role !== "ADMIN") return null;
  if ((session.tv ?? 0) !== user.tokenVersion) return null;
  return {
    ...user,
    adminRole: user.adminRole ?? ("ADMIN" as AdminRole),
  };
});

export async function requireAdmin() {
  return getCurrentAdmin();
}

export async function requireAdminPermission(permission: AdminPermission) {
  const admin = await getCurrentAdmin();
  if (!admin) return null;
  if (!hasAdminPermission(admin, permission)) return null;
  return admin;
}
