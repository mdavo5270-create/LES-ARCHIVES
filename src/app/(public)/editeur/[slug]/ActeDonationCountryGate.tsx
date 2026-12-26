import Link from "next/link";

const OPTIONS = [
  {
    id: "FR",
    flag: "🇫🇷",
    title: "France",
    subtitle: "Acte de donation",
    detail: "Document en français — tribunal et formalités françaises uniquement.",
  },
  {
    id: "UK",
    flag: "🇬🇧",
    title: "Royaume-Uni",
    subtitle: "Deed of Donation",
    detail: "Document en anglais — juridiction britannique uniquement.",
  },
  {
    id: "FR_UK",
    flag: "🇫🇷 🇬🇧",
    title: "France + Royaume-Uni",
    subtitle: "Acte bilingue inter-pays",
    detail: "Version française et anglaise — double reconnaissance.",
  },
] as const;

export function ActeDonationCountryGate({
  slug,
  vipSlug,
  backHref,
}: {
  slug: string;
  vipSlug?: string | null;
  backHref: string;
}) {
  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      <Link href={backHref} className="btn-back mb-6 inline-flex">
        ← Retour
      </Link>

      <div className="text-center mb-8">
        <p className="text-[10px] uppercase tracking-widest text-gold-600 font-semibold mb-2">
          Étape obligatoire
        </p>
        <h1 className="text-2xl sm:text-3xl font-serif text-archive-950">
          Pour quel pays générer l&apos;acte&nbsp;?
        </h1>
        <p className="text-sm text-archive-600 mt-3 max-w-xl mx-auto">
          Choisissez une option. L&apos;éditeur et le PDF seront préparés uniquement pour ce pays —
          sans mélange ni ambiguïté.
        </p>
      </div>

      <div className="grid gap-4">
        {OPTIONS.map((opt) => {
          const qs = new URLSearchParams();
          qs.set("pays", opt.id);
          if (vipSlug) qs.set("vip", vipSlug);
          const href = `/editeur/${slug}?${qs.toString()}`;
          return (
            <Link
              key={opt.id}
              href={href}
              className="group block rounded-2xl border-2 border-archive-200 bg-white p-5 sm:p-6 hover:border-gold-500 hover:shadow-md transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500"
            >
              <div className="flex items-start gap-4">
                <span className="text-3xl sm:text-4xl shrink-0" aria-hidden>
                  {opt.flag}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-lg text-archive-950 group-hover:text-archive-800">
                    {opt.title}
                  </p>
                  <p className="text-sm text-gold-700 font-medium mt-0.5">{opt.subtitle}</p>
                  <p className="text-sm text-archive-500 mt-2">{opt.detail}</p>
                </div>
                <span className="text-archive-400 group-hover:text-gold-600 text-xl shrink-0 mt-1">
                  →
                </span>
              </div>
            </Link>
          );
        })}
      </div>

      <p className="text-xs text-center text-archive-400 mt-8">
        Sans choix de pays, l&apos;éditeur ne s&apos;ouvre pas.
      </p>
    </div>
  );
}
