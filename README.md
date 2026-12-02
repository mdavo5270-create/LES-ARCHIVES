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
- **PDF** : pdf-lib / @react-pdf
- **Notifications** : WhatsApp Business API (à configurer)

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
npx prisma migrate dev
npm run dev
```

## Phases de développement

Voir le cahier des charges complet dans `/docs/CAHIER_DES_CHARGES.md`

## Sécurité

- Mots de passe hashés (bcrypt)
- Numéro de téléphone unique
- Accès temporaires avec expiration automatique
- Fichiers templates non accessibles publiquement
- Journal d'audit des opérations financières
