# Sites VIP — LES ARCHIVES

## Choix retenus
- URL fixe : `/v/[slug]` (ex. `https://les-archives.vercel.app/v/cabinet-oko`)
- Pas d’inscription publique sur le VIP
- Identifiant + mot de passe fournis par le Super Admin
- Catalogue entier gratuit (pas de crédits, pas d’achat)
- Un compte = un seul site VIP
- Compte VIP **interdit** sur la connexion publique

## Procédure admin
1. Connexion Super Admin → menu **Sites VIP**
2. Créer un site (nom + slug optionnel, sinon dérivé du nom)
3. Créer un ou plusieurs comptes VIP (identifiants `VIP…` + mots de passe affichés **une seule fois**)
4. Transmettre au client : URL `/v/slug` + identifiant + mot de passe
5. Pour couper l’accès : désactiver le site ou bloquer le compte utilisateur

## Coté client VIP
1. Ouvre `/v/son-slug`
2. Se connecte
3. Catalogue → éditeur → PDF sans paiement

## Base de données
Si le déploiement échoue faute de table, exécuter `docs/VIP_MIGRATION.sql` dans Supabase SQL Editor.
