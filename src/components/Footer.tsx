import Link from "next/link";

export function Footer() {
  return (
    <footer className="bg-archive-900 text-archive-200 mt-auto">
      <div className="max-w-7xl mx-auto px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div>
            <h3 className="font-serif text-xl text-white mb-3">LES ARCHIVES</h3>
            <p className="text-sm leading-relaxed">
              Plateforme de documents professionnels numériques. Achetez des
              crédits, personnalisez vos templates et générez vos PDF.
            </p>
          </div>
          <div>
            <h4 className="font-medium text-white mb-3">Navigation</h4>
            <ul className="space-y-2 text-sm">
              <li>
                <Link href="/templates" className="hover:text-gold-400">
                  Templates
                </Link>
              </li>
              <li>
                <Link href="/tarifs" className="hover:text-gold-400">
                  Tarifs crédits
                </Link>
              </li>
              <li>
                <Link href="/inscription" className="hover:text-gold-400">
                  Créer un compte
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <h4 className="font-medium text-white mb-3">Support</h4>
            <ul className="space-y-2 text-sm">
              <li>
                <Link href="/recuperation" className="hover:text-gold-400">
                  Récupérer mon compte
                </Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="mt-8 pt-6 border-t border-archive-700 text-center text-xs">
          © {new Date().getFullYear()} LES ARCHIVES — Tous droits réservés. FCFA.
        </div>
      </div>
    </footer>
  );
}
