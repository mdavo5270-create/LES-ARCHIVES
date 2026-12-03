# Sécurité — déploiement et exploitation

## Variables obligatoires en production
- `NEXTAUTH_SECRET` (32+ caractères, aléatoire) : l'application **refuse de démarrer les sessions** sans lui.
- `TELEGRAM_WEBHOOK_SECRET` (16+ caractères) : sans lui le webhook répond 503.
- `TRUSTED_IP_HEADER` et, idéalement, `ADMIN_ALLOWED_IPS`.
- `ADMIN_PASSWORD` (12+ caractères) pour le seed.

## Après la mise à jour
1. `npx prisma db push` (ajoute `tokenVersion` et `lastTotpStep`).
2. Exécuter `docs/SECURITE_MIGRATION.sql` (RLS, contraintes, index uniques).
3. Les anciennes sessions sont invalidées (nouveaux jetons séparés utilisateur/admin) : tout le monde se reconnecte.
4. Les admins qui avaient le 2FA activé n'ont rien à refaire (secret rechiffré à la prochaine modification).
5. Si `NEXTAUTH_SECRET` a déjà été exposé ou était la valeur d'exemple : le changer, changer aussi `ADMIN_PASSWORD`
   et réinitialiser les mots de passe admin.

## Limites connues (non corrigées par le code)
- Le numéro de téléphone n'est pas vérifié par SMS/OTP à l'inscription : prévoir un fournisseur SMS/WhatsApp.
- Le 2FA reste facultatif : l'imposer au moins aux SUPER_ADMIN et FINANCE_MANAGER.
- Pas de codes de secours 2FA.
- Sauvegardes : activer PITR côté Supabase ; l'export JSON n'est pas une sauvegarde complète.
