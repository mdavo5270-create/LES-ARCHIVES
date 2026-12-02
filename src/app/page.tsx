import Link from "next/link";

export default function HomePage() {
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
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link href="/inscription" className="btn-gold text-lg px-8 py-3">
              Créer mon compte
            </Link>
            <Link
              href="/templates"
              className="btn-secondary text-lg px-8 py-3 border-archive-500 text-white hover:bg-archive-800"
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
              Achetez des packs de crédits en FCFA. Les crédits n'expirent jamais.
            </p>
          </div>
          <div className="card p-6 text-center">
            <div className="text-3xl mb-4">③</div>
            <h3 className="font-semibold text-lg mb-2">Achetez & générez</h3>
            <p className="text-sm text-archive-600">
              Accès temporaire 24h ou définitif. Personnalisez et générez autant de
              PDF que vous voulez pendant la période d'accès.
            </p>
          </div>
        </div>
      </section>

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
