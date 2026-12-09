import Link from "next/link";

export function Footer() {
  return (
    <footer className="bg-archive-900 text-archive-200 mt-auto">
      <div className="max-w-7xl mx-auto px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div>
            <h3 className="font-serif text-xl text-white mb-3">LES ARCHIVES</h3>
            <p className="text-sm leading-relaxed">
              Des modèles de documents professionnels à personnaliser et
              télécharger en PDF. Paiement en crédits (FCFA), sans abonnement.
            </p>
          </div>
          <div>
            <h4 className="font-medium text-white mb-3">Pour commencer</h4>
            <ul className="space-y-2 text-sm">
              <li>
                <Link href="/templates" className="hover:text-gold-400">
                  Catalogue des documents
                </Link>
              </li>
              <li>
                <Link href="/tarifs" className="hover:text-gold-400">
                  Tarifs & crédits
                </Link>
              </li>
              <li>
                <Link href="/inscription" className="hover:text-gold-400">
                  Créer un compte
                </Link>
              </li>
              <li>
                <Link href="/connexion" className="hover:text-gold-400">
                  Se connecter
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <h4 className="font-medium text-white mb-3">Aide</h4>
            <ul className="space-y-2 text-sm">
              <li>
                <Link href="/#comment-ca-marche" className="hover:text-gold-400">
                  Comment ça marche
                </Link>
              </li>
              <li>
                <Link href="/mon-compte/support" className="hover:text-gold-400">
                  Contacter le support
                </Link>
              </li>
              <li>
                <Link href="/mon-compte/recharger" className="hover:text-gold-400">
                  Recharger mon solde
                </Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-archive-700 mt-8 pt-6 text-xs text-archive-400 flex flex-col sm:flex-row justify-between gap-2">
          <span>© {new Date().getFullYear()} LES ARCHIVES. Tous droits réservés.</span>
          <span>Documents numériques professionnels · FCFA</span>
        </div>
      </div>
    </footer>
  );
}
