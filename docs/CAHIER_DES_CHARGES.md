# Cahier des charges — LES ARCHIVES

Voir le message d'origine pour le CDC fonctionnel complet.

## Décisions verrouillées

1. **Crédits** : n'expirent jamais.
2. **Templates** : deux tarifs configurables (temporaire 24h / définitif).
3. **PDF** : génération illimitée pendant la période d'accès achetée (pas de second débit).

## Stack

- Next.js 15 (App Router)
- Prisma + PostgreSQL
- Auth custom (identifiant ARCH-YYYY-XXXXX + bcrypt)
- pdf-lib pour génération PDF
- WhatsApp Business API (optionnel)

## Démarrage

```bash
npm install
cp .env.example .env
# Configurer DATABASE_URL
npx prisma migrate dev --name init
npm run db:seed
npm run dev
```

Admin par défaut (seed) :
- Identifiant : `ARCH-2026-00001`
- Mot de passe : valeur de `ADMIN_PASSWORD` ou `Admin@2026!`
- Téléphone : valeur de `ADMIN_PHONE` ou `+22997000000`

## Phases restantes / améliorations

- Formulaire admin complet pour CRUD templates + upload fichiers
- Stockage fichiers (S3 / local) pour templates originaux et PDF
- Injection réelle dans fichiers PDF/DOCX existants
- Paiements automatiques (Mobile Money Bénin)
- Notifications in-app + expiration bientôt
- Favoris et recherche avancée
- Tests automatisés et hardening sécurité
