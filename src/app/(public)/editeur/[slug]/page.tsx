import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { hasAccessToTemplate } from "@/lib/credits";
import { EditorForm } from "./EditorForm";
import { ActeDonationCountryGate } from "./ActeDonationCountryGate";
import type { TemplateField, TemplateLayout } from "@/types";

const VALID_PAYS = new Set(["FR", "UK", "FR_UK"]);

export default async function EditeurPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const paysRaw = typeof sp.pays === "string" ? sp.pays.toUpperCase() : "";
  const pays = VALID_PAYS.has(paysRaw) ? paysRaw : null;

  const [user, template] = await Promise.all([
    getCurrentUser(),
    prisma.template.findFirst({ where: { slug, isPublished: true } }),
  ]);
  if (!user) redirect("/connexion");
  if (!template) notFound();

  const vipSlug =
    user.vipSite?.slug ||
    (user.vipSiteId
      ? (
          await prisma.vipSite.findUnique({
            where: { id: user.vipSiteId },
            select: { slug: true },
          })
        )?.slug
      : null);

  const access = await hasAccessToTemplate(user.id, template.id);
  if (!access.hasAccess) {
    redirect(vipSlug ? `/v/${vipSlug}/templates` : `/templates/${slug}`);
  }

  const fields = (template.fields as unknown as TemplateField[]) || [];
  const layout = (template.layout as unknown as TemplateLayout | null) || null;
  const isActeDonation = layout?.renderer === "acte-donation";
  const backHref = vipSlug ? `/v/${vipSlug}/templates` : `/templates/${slug}`;

  if (isActeDonation && !pays) {
    return (
      <ActeDonationCountryGate slug={slug} vipSlug={vipSlug} backHref={backHref} />
    );
  }

  const maxGen = access.purchase?.maxGenerations ?? null;
  const remainingGen =
    maxGen !== null ? Math.max(0, maxGen - (access.purchase?.usedGenerations || 0)) : null;

  const countryLabel =
    pays === "FR"
      ? "France — Acte de donation"
      : pays === "UK"
        ? "Royaume-Uni — Deed of Donation"
        : pays === "FR_UK"
          ? "France + Royaume-Uni — Acte bilingue"
          : null;

  const tailoredFields: TemplateField[] = isActeDonation
    ? fields
        .filter((f) => {
          if (f.key === "pays") return false;
          if (pays === "FR" && f.key === "juridiction_uk") return false;
          if (pays === "UK" && f.key === "tribunal") return false;
          return true;
        })
        .map((f) => {
          if (pays === "UK" && f.key === "avocat_nom") {
            return { ...f, label: "Counsel / Solicitor name" };
          }
          if (pays === "UK" && f.key === "articles_loi") {
            return { ...f, label: "Legal references (optional)" };
          }
          return f;
        })
    : fields;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
        <div>
          {isActeDonation ? (
            <Link
              href={`/editeur/${slug}${vipSlug ? `?vip=${vipSlug}` : ""}`}
              className="btn-back mb-2"
            >
              ← Changer de pays
            </Link>
          ) : (
            <Link href={backHref} className="btn-back mb-2">
              ← {vipSlug ? "Retour aux documents VIP" : "Retour au template"}
            </Link>
          )}
          <h1 className="text-2xl font-serif mt-1">{template.name}</h1>
          {countryLabel && (
            <p className="text-sm font-medium text-gold-700 mt-1">{countryLabel}</p>
          )}
          <p className="text-sm text-archive-500">
            {vipSlug
              ? "Accès VIP — génération PDF illimitée, sans crédit"
              : access.purchase?.type === "PERMANENT"
                ? "Accès définitif — génération PDF illimitée"
                : remainingGen !== null && maxGen !== null
                  ? `Pack limité — ${remainingGen} document(s) restant(s) à générer sur ${maxGen}`
                  : `Accès temporaire — expire le ${new Date(
                      access.purchase!.expiresAt!
                    ).toLocaleString("fr-FR")}`}
          </p>
        </div>
        <div className="text-xs bg-archive-100 text-archive-700 px-4 py-2 rounded-full">
          {remainingGen !== null
            ? `${remainingGen}/${maxGen} document(s) restant(s) · PDF final sans filigrane`
            : "Aucun crédit supplémentaire débité · PDF final sans filigrane"}
        </div>
      </div>

      <EditorForm
        templateId={template.id}
        templateSlug={slug}
        templateName={template.name}
        fields={tailoredFields}
        layout={layout}
        initialRemaining={remainingGen}
        initialMaxGenerations={maxGen}
        vipSlug={vipSlug || undefined}
        initialPays={pays || undefined}
      />
    </div>
  );
}
