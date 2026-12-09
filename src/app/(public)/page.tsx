import Link from "next/link";
import { Search, FileText, Wallet, Download, ShieldCheck } from "lucide-react";
import { getCachedHomeData } from "@/lib/catalog-cache";

export default async function HomePage() {
  const { featuredTemplates, categories } = await getCachedHomeData();

  return (
    <div>
      <section className="bg-archive-950 text-white py-16 md:py-20 px-4">
        <div className="max-w-3xl mx-auto text-center">
          <p className="text-gold-400 text-sm font-medium tracking-wide mb-3">
            Documents professionnels · Bénin & Afrique de l&apos;Ouest
          </p>
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-serif mb-5 leading-tight">
            Remplissez un modèle,
            <br />
            <span className="text-gold-400">téléchargez votre PDF</span>
          </h1>
          <p className="text-base md:text-lg text-archive-200 mb-8 max-w-xl mx-auto leading-relaxed">
            Quittances, contrats, attestations… Choisissez un modèle, payez en
            crédits (FCFA), personnalisez les infos, et obtenez votre document
            prêt à imprimer.
          </p>

          <form
            action="/templates"
            method="GET"
            className="max-w-lg mx-auto mb-8 flex flex-col sm:flex-row gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-archive-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                name="q"
                placeholder="Ex. : quittance, contrat, facture…"
                className="w-full pl-10 pr-4 py-3 rounded-lg text-archive-950 bg-white focus:outline-none focus:ring-2 focus:ring-gold-400 text-sm"
              />
            </div>
            <button type="submit" className="btn-gold px-6 py-3">
              Rechercher
            </button>
          </form>

          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link href="/inscription" className="btn-gold text-base px-8 py-3">
              Créer mon compte gratuit
            </Link>
            <Link
              href="/templates"
              className="btn-secondary text-base px-8 py-3 border-archive-500 text-white bg-transparent hover:bg-archive-800"
            >
              Voir les documents
            </Link>
          </div>
        </div>
      </section>

      <section id="comment-ca-marche" className="py-14 px-4 max-w-5xl mx-auto">
        <h2 className="text-2xl font-serif text-center text-archive-900 mb-2">
          Comment ça marche ?
        </h2>
        <p className="text-center text-sm text-archive-500 mb-10 max-w-lg mx-auto">
          Quatre étapes. Pas d&apos;abonnement. Vous ne payez que ce que vous utilisez.
        </p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            {
              n: "1",
              title: "Créez votre compte",
              text: "Inscription gratuite avec votre nom et numéro de téléphone.",
            },
            {
              n: "2",
              title: "Ajoutez des crédits",
              text: "Rechargez en FCFA (Mobile Money). Vos crédits ne caduquent jamais.",
            },
            {
              n: "3",
              title: "Choisissez un modèle",
              text: "Parcourez le catalogue et achetez l’accès au document voulu.",
            },
            {
              n: "4",
              title: "Personnalisez & PDF",
              text: "Remplissez les champs, générez et téléchargez votre PDF.",
            },
          ].map((s) => (
            <div key={s.n} className="card p-5 text-center h-full">
              <div className="w-10 h-10 rounded-full bg-gold-500 text-white font-bold flex items-center justify-center mx-auto mb-3">
                {s.n}
              </div>
              <h3 className="font-semibold text-archive-900 mb-2">{s.title}</h3>
              <p className="text-sm text-archive-600 leading-relaxed">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-white border-y border-archive-200 py-12 px-4">
        <div className="max-w-5xl mx-auto grid sm:grid-cols-3 gap-8">
          <div className="flex gap-3">
            <Wallet className="w-6 h-6 text-gold-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-archive-900 mb-1">Paiement simple</h3>
              <p className="text-sm text-archive-600">
                Crédits en FCFA. Pas d&apos;abonnement mensuel : vous rechargez
                quand vous en avez besoin.
              </p>
            </div>
          </div>
          <div className="flex gap-3">
            <FileText className="w-6 h-6 text-gold-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-archive-900 mb-1">Deux types d&apos;accès</h3>
              <p className="text-sm text-archive-600">
                <strong>Limité</strong> : pour un besoin ponctuel.{" "}
                <strong>Définitif</strong> : le modèle reste dans votre bibliothèque.
              </p>
            </div>
          </div>
          <div className="flex gap-3">
            <Download className="w-6 h-6 text-gold-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-archive-900 mb-1">PDF sans surcoût</h3>
              <p className="text-sm text-archive-600">
                Une fois le modèle acheté, générez autant de PDF que nécessaire
                pendant votre période d&apos;accès — sans repayer.
              </p>
            </div>
          </div>
        </div>
      </section>

      {featuredTemplates.length > 0 && (
        <section className="py-14 px-4 max-w-6xl mx-auto">
          <div className="flex items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="text-2xl font-serif text-archive-900">
                Documents disponibles
              </h2>
              <p className="text-sm text-archive-500 mt-1">
                Prix en crédits. Le taux FCFA / crédit est indiqué sur la page Tarifs.
              </p>
            </div>
            <Link
              href="/templates"
              className="text-sm font-medium text-archive-800 underline shrink-0"
            >
              Tout le catalogue →
            </Link>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {featuredTemplates.map((t) => (
              <Link
                key={t.id}
                href={`/templates/${t.slug}`}
                className="card p-5 hover:shadow-md transition group"
              >
                <p className="text-xs text-archive-500 mb-1">{t.category.name}</p>
                <h3 className="font-semibold text-lg mb-2 group-hover:text-gold-700 transition">
                  {t.name}
                </h3>
                {t.description && (
                  <p className="text-xs text-archive-600 line-clamp-2 mb-4">
                    {t.description}
                  </p>
                )}
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-archive-100 text-archive-800">
                    Accès limité · <strong className="ml-1">{t.temporaryPrice} cr.</strong>
                  </span>
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-gold-50 text-gold-800 border border-gold-200">
                    Définitif · <strong className="ml-1">{t.permanentPrice} cr.</strong>
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {categories.length > 0 && (
        <section className="pb-14 px-4 max-w-6xl mx-auto">
          <h2 className="text-xl font-serif mb-5 text-archive-900">
            Parcourir par catégorie
          </h2>
          <div className="flex flex-wrap gap-2.5">
            {categories.map((c) => (
              <Link
                key={c.id}
                href={`/templates?category=${c.slug}`}
                className="px-4 py-2 rounded-full bg-white border border-archive-200 text-sm text-archive-800 hover:border-gold-500 hover:text-gold-800 transition"
              >
                {c.name}
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="bg-archive-50 border-t border-archive-200 py-14 px-4">
        <div className="max-w-3xl mx-auto">
          <h2 className="text-2xl font-serif text-center text-archive-900 mb-8">
            Questions fréquentes
          </h2>
          <div className="space-y-4">
            {[
              {
                q: "C’est quoi un crédit ?",
                a: "C’est l’unité de paiement sur LES ARCHIVES. Vous achetez des crédits en FCFA, puis vous les utilisez pour débloquer des modèles de documents.",
              },
              {
                q: "Différence entre accès limité et définitif ?",
                a: "L’accès limité convient à un besoin ponctuel. L’accès définitif ajoute le modèle à votre bibliothèque pour toujours (selon le tarif affiché).",
              },
              {
                q: "Dois-je payer à chaque PDF ?",
                a: "Non. Une fois le modèle acheté, vous pouvez générer plusieurs PDF pendant la période d’accès, sans crédit supplémentaire par fichier.",
              },
              {
                q: "Mes crédits expirent-ils ?",
                a: "Non. Vos crédits restent disponibles même si vous n’utilisez pas la plateforme pendant longtemps.",
              },
            ].map((item) => (
              <details key={item.q} className="card p-4 group open:shadow-md">
                <summary className="font-medium text-archive-900 cursor-pointer list-none flex items-center justify-between gap-3">
                  {item.q}
                  <span className="text-archive-400 text-lg group-open:rotate-45 transition">+</span>
                </summary>
                <p className="text-sm text-archive-600 mt-3 leading-relaxed pl-0.5">
                  {item.a}
                </p>
              </details>
            ))}
          </div>
          <div className="text-center mt-8">
            <Link href="/tarifs" className="text-sm font-medium underline text-archive-800">
              Voir les tarifs et packs de crédits →
            </Link>
          </div>
        </div>
      </section>

      <section className="bg-archive-950 text-white py-12 px-4">
        <div className="max-w-2xl mx-auto text-center">
          <ShieldCheck className="w-8 h-8 text-gold-400 mx-auto mb-3" />
          <h2 className="text-2xl font-serif mb-3">Prêt à générer votre document ?</h2>
          <p className="text-archive-300 text-sm mb-6">
            Compte gratuit. Pas d&apos;abonnement. Paiement uniquement pour les
            modèles que vous utilisez.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link href="/inscription" className="btn-gold px-8 py-3">
              Créer mon compte
            </Link>
            <Link
              href="/templates"
              className="btn-secondary border-archive-600 text-white bg-transparent hover:bg-archive-800 px-8 py-3"
            >
              Explorer le catalogue
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
