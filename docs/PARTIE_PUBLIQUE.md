# Espace public — LES ARCHIVES

Routes publiques déjà dans le dépôt (branche `main`) :

| Chemin | Fichier |
| --- | --- |
| `/` | `src/app/page.tsx` |
| `/templates` | `src/app/templates/page.tsx` |
| `/templates/[slug]` | `src/app/templates/[slug]/page.tsx` |
| `/categories` | `src/app/categories/page.tsx` |
| `/tarifs` | `src/app/tarifs/page.tsx` |
| `/inscription` | `src/app/inscription/page.tsx` |
| `/connexion` | `src/app/connexion/page.tsx` |
| `/recuperation` | `src/app/recuperation/page.tsx` |

API publiques associées :

- `src/app/api/auth/register`
- `src/app/api/auth/login`
- `src/app/api/auth/recover`
- `src/app/api/templates`
- `src/app/api/categories`
- `src/app/api/packages`

Les fichiers originaux des templates ne sont jamais exposés (`originalFileKey` est retiré des réponses catalogue).
