# LES ARCHIVES

Plateforme commerciale de documents numériques.

## Description

LES ARCHIVES permet aux utilisateurs d'accéder à une bibliothèque de templates professionnels, d'acheter des crédits, d'acheter des accès temporaires (24h) ou définitifs aux templates, de personnaliser et de générer des PDF.

**Monnaie :** FCFA  
**Modèle économique :** Vente de crédits + droits d'utilisation (temporaire / définitif)

## Architecture

- **Frontend + Backend** : Next.js 15 (App Router)
- **Base de données** : PostgreSQL + Prisma
- **Auth** : Système custom (identifiant ARCH-YYYY-XXXXX + mot de passe hashé)
- **PDF** : pdf-lib

## Structure des espaces

| Espace | Description |
|--------|-------------|
| Public | Accueil, catalogue, inscription, connexion |
| Utilisateur | Portefeuille, achats, éditeur, bibliothèque |
| Admin | Dashboard, gestion templates, recharges, assistance |

## Démarrage rapide

```bash
npm install
cp .env.example .env
# Configurer DATABASE_URL et secrets
npm run db:push
npm run dev
```

## Mise en production

- Appliquer le schéma Prisma à la base avant de déployer le code (`npm run db:push`).
- Régler `DATABASE_URL` dans Vercel avec `connection_limit=1`; `vercel.json` place les fonctions en `dub1`, aligné sur la région `eu-west-1` de l'exemple. Ajuster `regions` si le projet Supabase réel se trouve ailleurs.
- Définir `ADMIN_ALLOWED_IPS` dans l'environnement de production. Les pages et API admin refusent désormais l'accès si la liste est vide.
- Définir `CRON_SECRET` dans Vercel et ajouter la même valeur dans les secrets du dépôt GitHub Actions. Le cron Vercel effectue la maintenance quotidienne; le workflow GitHub la relance toutes les 15 minutes lorsqu'il dispose du secret.
- Laisser `TELEGRAM_POLLER` vide ou à `off` sur Vercel. Le webhook reçoit les mises à jour, les chiffre dans la file de traitement et les déduplique par `update_id`.
- Configurer `DATA_ENCRYPTION_KEY` ou `NEXTAUTH_SECRET` en production pour chiffrer les mises à jour Telegram en attente.

## Sécurité

- Mots de passe hashés (bcrypt)
- Numéro de téléphone unique
- Accès temporaires avec expiration automatique
- Fichiers templates non accessibles publiquement
- Journal d'audit des opérations financières
