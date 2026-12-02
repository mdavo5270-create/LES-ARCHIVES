# Cahier des charges — LES ARCHIVES

## Décisions verrouillées

1. **Crédits** : n'expirent jamais.
2. **Templates** : deux tarifs configurables (temporaire 24h / définitif).
3. **PDF** : génération illimitée pendant la période d'accès achetée (pas de second débit).

## Stack

- Next.js 15 (App Router)
- Prisma + PostgreSQL
- Auth custom (identifiant ARCH-YYYY-XXXXX + bcrypt)
- pdf-lib pour génération PDF

## Démarrage

```bash
npm install
cp .env.example .env
npx prisma migrate dev --name init
npm run db:seed
npm run dev
```

Admin par défaut (seed) :
- Identifiant : `ARCH-2026-00001`
- Mot de passe : valeur de `ADMIN_PASSWORD` ou `Admin@2026!`
- Téléphone : valeur de `ADMIN_PHONE` ou `+22997000000`
