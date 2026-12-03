import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { hasAccessToTemplate } from "@/lib/credits";
import { PurchaseButtons } from "./PurchaseButtons";
import { FavoriteButton } from "@/components/FavoriteButton";
import type { TemplateField } from "@/types";

export default async function TemplateDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [template, user] = await Promise.all([
    prisma.template.findFirst({
      where: { slug, isPublished: true, isVisible: true },
      include: { category: true },
    }),
    getCurrentUser(),
  ]);

  if (!template) notFound();

  let access: {
    hasAccess: boolean;
    purchase?: {
      id: string;
      type: "TEMPORARY" | "PERMANENT";
      expiresAt: Date | null;
      maxGenerations: number | null;
      usedGenerations: number;
    };
  } = { hasAccess: false };
  let isFavorite = false;

  if (user) {
    const [acc, fav] = await Promise.all([
      hasAccessToTemplate(user.id, template.id),
      prisma.favorite.findUnique({
        where: { userId_templateId: { userId: user.id, templateId: template.id } },
      }),
    ]);
    access = acc;
    isFavorite = Boolean(fav);
  }

  const fields = (template.fields as unknown as TemplateField[]) || [];

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <Link href="/templates" className="btn-back mb-4">
        ← Retour au catalogue
      </Link>

      <div className="grid md:grid-cols-2 gap-8">
        <div className="space-y-4">
          <div className="card overflow-hidden">
            <div className="h-64 bg-archive-100 flex items-center justify-center">
              {template.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={template.imageUrl}
                  alt={template.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-6xl">📄</span>
              )}
            </div>
          </div>

          {fields.length > 0 && (
            <div className="card p-5">
              <h2 className="font-semibold text-sm text-archive-800 mb-3">
                Champs personnalisables inclus ({fields.length})
              </h2>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-archive-600">
                {fields.map((f) => (
                  <li key={f.key} className="flex items-center gap-1.5">
                    <span className="text-gold-600">•</span>
                    <span>{f.label}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm text-archive-500 mb-1">{template.category.name}</p>
              <h1 className="text-3xl font-serif mb-4">{template.name}</h1>
            </div>
            {user && (
              <FavoriteButton templateId={template.id} initialFavorite={isFavorite} compact />
            )}
          </div>

          {template.description && (
            <p className="text-archive-600 mb-6 leading-relaxed">{template.description}</p>
          )}

          <div className="card p-5 mb-6 space-y-3">
            <div className="flex justify-between items-center">
              <div>
                <p className="font-medium">
                  {template.temporaryMaxGenerations
                    ? `Pack ${template.temporaryMaxGenerations} générations`
                    : "Accès temporaire (24 heures)"}
                </p>
                <p className="text-sm text-archive-500">
                  {template.temporaryMaxGenerations
                    ? `Générez jusqu'à ${template.temporaryMaxGenerations} PDF officiels sans filigrane`
                    : "Personnalisation + génération PDF illimitée pendant 24h"}
                </p>
              </div>
              <p className="text-xl font-semibold">{template.temporaryPrice} cr.</p>
            </div>
            {template.pack2Price && template.pack2MaxGenerations && (
              <>
                <hr className="border-archive-100" />
                <div className="flex justify-between items-center">
                  <div>
                    <p className="font-medium">
                      Pack {template.pack2MaxGenerations} générations
                    </p>
                    <p className="text-sm text-archive-500">
                      Générez jusqu&apos;à {template.pack2MaxGenerations} PDF officiels sans filigrane
                    </p>
                  </div>
                  <p className="text-xl font-semibold">{template.pack2Price} cr.</p>
                </div>
              </>
            )}
            <hr className="border-archive-100" />
            <div className="flex justify-between items-center">
              <div>
                <p className="font-medium">Achat définitif</p>
                <p className="text-sm text-archive-500">
                  Accès illimité à vie dans votre bibliothèque personnelle
                </p>
              </div>
              <p className="text-xl font-semibold text-archive-900">
                {template.permanentPrice} cr.
              </p>
            </div>
          </div>

          {access.hasAccess ? (
            <div className="space-y-3">
              <div className="bg-green-50 text-green-800 text-sm p-3 rounded-lg">
                {access.purchase?.type === "PERMANENT"
                  ? "Vous possédez un accès définitif à ce template."
                  : access.purchase?.maxGenerations !== null &&
                    access.purchase?.maxGenerations !== undefined
                  ? `Pack actif : ${
                      access.purchase.maxGenerations - access.purchase.usedGenerations
                    } génération(s) restante(s) sur ${access.purchase.maxGenerations}.`
                  : `Accès temporaire actif jusqu'au ${new Date(
                      access.purchase!.expiresAt!
                    ).toLocaleString("fr-FR")}.`}
              </div>
              <Link
                href={`/editeur/${template.slug}`}
                className="btn-primary w-full text-center block"
              >
                Ouvrir l&apos;éditeur
              </Link>
              {access.purchase?.type === "TEMPORARY" && (
                <PurchaseButtons
                  templateId={template.id}
                  templateSlug={template.slug}
                  temporaryPrice={template.temporaryPrice}
                  temporaryMaxGenerations={template.temporaryMaxGenerations}
                  pack2Price={template.pack2Price}
                  pack2MaxGenerations={template.pack2MaxGenerations}
                  permanentPrice={template.permanentPrice}
                  userCredits={user!.credits}
                  hasActiveTemporary={true}
                />
              )}
            </div>
          ) : user ? (
            <PurchaseButtons
              templateId={template.id}
              templateSlug={template.slug}
              temporaryPrice={template.temporaryPrice}
              temporaryMaxGenerations={template.temporaryMaxGenerations}
              pack2Price={template.pack2Price}
              pack2MaxGenerations={template.pack2MaxGenerations}
              permanentPrice={template.permanentPrice}
              userCredits={user.credits}
            />
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-archive-600">
                Connectez-vous ou créez un compte pour acheter ce template.
              </p>
              <div className="flex gap-3">
                <Link href="/connexion" className="btn-secondary flex-1 text-center">
                  Connexion
                </Link>
                <Link href="/inscription" className="btn-primary flex-1 text-center">
                  Créer un compte
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
