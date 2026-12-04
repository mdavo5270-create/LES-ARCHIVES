import { prisma } from "./prisma";

/**
 * Limiteur de débit simple adossé à la base (fonctionne en multi-instances / serverless).
 * Retourne true si la requête est autorisée, false si la limite est atteinte.
 * Seules les requêtes autorisées sont enregistrées : le volume stocké reste borné.
 */
export async function rateLimit(
  scope: string,
  subject: string,
  max: number,
  windowMs: number
): Promise<boolean> {
  const action = `RL:${scope}`;
  const since = new Date(Date.now() - windowMs);
  try {
    return await prisma.$transaction(async (tx) => {
      // pg_advisory_xact_lock returns void. $queryRaw cannot deserialize void
      // (Prisma + pooler) and was failing every login/register/recharge on the user bot.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${action}), hashtext(${subject}))`;
      const count = await tx.auditLog.count({
        where: { action, ip: subject, createdAt: { gte: since } },
      });
      if (count >= max) return false;
      await tx.auditLog.create({ data: { action, ip: subject, entity: "RateLimit" } });
      return true;
    });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") {
      return false;
    }
    throw error;
  }
}

export const TOO_MANY = { error: "Trop de requêtes. Veuillez réessayer plus tard." };
