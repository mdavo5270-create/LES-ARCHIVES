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
  const count = await prisma.auditLog.count({
    where: { action, ip: subject, createdAt: { gte: since } },
  });
  if (count >= max) return false;
  await prisma.auditLog.create({ data: { action, ip: subject, entity: "RateLimit" } });
  return true;
}

export const TOO_MANY = { error: "Trop de requêtes. Veuillez réessayer plus tard." };
