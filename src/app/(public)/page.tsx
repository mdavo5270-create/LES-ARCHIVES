import Link from "next/link";
import { Search } from "lucide-react";
import { getCachedHomeData } from "@/lib/catalog-cache";

export default async function HomePage() {
  const { featuredTemplates, categories } = await getCachedHomeData();

  return (
    <div>
      {/* Hero */}
      <section className="bg-archive-950 text-white py-20 px-4">
        <div className="max-w-4xl mx-auto text-center">
          <h1 className="text-4xl md:text-5xl font-serif mb-6 leading-tight">
            Vos documents professionnels,
            <br />
            <span className="text-gold-400">prêts en quelques clics</span>
          </h1>
          <p className="text-lg text-archive-200 mb-8 max-w-2xl mx-auto">
            Accédez à une bibliothèque de templates professionnels. Achetez des
            crédits, personnalisez et générez vos PDF. Accès temporaire 24h ou
            définitif.
          </p>

          <form
            action="/templates"
            method="GET"
            className="max-w-xl mx-auto mb-8 flex gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-archive-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                name="q"
                placeholder="Rechercher un document (ex : quittance, contrat, facture...)"
                className="w-full pl-10 pr-4 py-3 rounded-lg text-archive-950 bg-white focus:outline-none focus:ring-2 focus:ring-gold-400"
              />
            </div>
            <button type="submit" className="btn-gold px-6">
              Chercher
            </button>
          </form>

          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link href="/inscription" className="btn-gold text-lg px-8 py-3">
              Créer mon compte
            </Link>
            <Link
              href="/templates"
              className="btn-secondary text-lg px-8 py-3 border-archive-500 text-white bg-transparent hover:bg-archive-800"
            >
              Voir les templates
            </Link>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="py-16 px-4 max-w-6xl mx-auto">
        <h2 className="text-2xl font-serif text-center mb-12 text-archive-900">
          Comment ça marche ?
        </h2>
        <div className="grid md:grid-cols-3 gap-8">
          <div className="card p-6 text-center">
            <div className="text-3xl mb-4">①</div>
            <h3 className="font-semibold text-lg mb-2">Créez votre compte</h3>
            <p className="text-sm text-archive-600">
              Inscription simple avec nom, prénom et numéro de téléphone. Identifiant
              et mot de passe générés automatiquement.
            </p>
          </div>
          <div className="card p-6 text-center">
            <div className="text-3xl mb-4">②</div>
            <h3 className="font-semibold text-lg mb-2">Rechargez vos crédits</h3>
            <p className="text-sm text-archive-600">
              Achetez des packs de crédits en FCFA. Les crédits n&apos;expirent jamais.
            </p>
          </div>
          <div className="card p-6 text-center">
            <div className="text-3xl mb-4">③</div>
            <h3 className="font-semibold text-lg mb-2">Achetez &amp; générez</h3>
            <p className="text-sm text-archive-600">
              Accès temporaire 24h ou définitif. Personnalisez et générez autant de
              PDF que vous voulez pendant la période d&apos;accès.
            </p>
          </div>
        </div>
      </section>

      {/* Modèles populaires */}
      {featuredTemplates.length > 0 && (
        <section className="py-12 px-4 max-w-6xl mx-auto border-t border-archive-200">
          <div className="flex items-center justify-between mb-8">
            <h2 className="text-2xl font-serif text-archive-900">
              Modèles disponibles
            </h2>
            <Link href="/templates" className="text-sm text-archive-700 underline">
              Tout voir →
            </Link>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {featuredTemplates.map((t) => (
              <Link
                key={t.id}
                href={`/templates/${t.slug}`}
                className="card p-5 hover:shadow-md transition"
              >
                <p className="text-xs text-archive-500 mb-1">{t.category.name}</p>
                <h3 className="font-semibold text-lg mb-2">{t.name}</h3>
                {t.description && (
                  <p className="text-xs text-archive-600 line-clamp-2 mb-3">
                    {t.description}
                  </p>
                )}
                <div className="flex flex-wrap gap-3 text-xs text-archive-700">
                  <span>
                    {t.temporaryMaxGenerations
                      ? `${t.temporaryMaxGenerations} gén. : `
                      : "24h : "}
                    <strong>{t.temporaryPrice} cr.</strong>
                  </span>
                  {t.pack2Price && t.pack2MaxGenerations && (
                    <span>
                      {t.pack2MaxGenerations} gén. : <strong>{t.pack2Price} cr.</strong>
                    </span>
                  )}
                  <span>Définitif : <strong>{t.permanentPrice} cr.</strong></span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Catégories */}
      {categories.length > 0 && (
        <section className="py-10 px-4 max-w-6xl mx-auto">
          <h2 className="text-xl font-serif mb-6 text-archive-900">Catégories</h2>
          <div className="flex flex-wrap gap-3">
            {categories.map((c) => (
              <Link
                key={c.id}
                href={`/templates?category=${c.slug}`}
                className="px-4 py-2 rounded-full bg-white border border-archive-200 text-sm hover:border-gold-500 transition"
              >
                {c.name}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* CTA */}
      <section className="bg-archive-100 py-12 px-4">
        <div className="max-w-3xl mx-auto text-center">
          <h2 className="text-2xl font-serif mb-4">Prêt à commencer ?</h2>
          <p className="text-archive-600 mb-6">
            Rejoignez LES ARCHIVES et accédez à des documents professionnels de
            qualité.
          </p>
          <Link href="/inscription" className="btn-primary">
            Créer mon compte gratuitement
          </Link>
        </div>
      </section>
    </div>
  );
}
