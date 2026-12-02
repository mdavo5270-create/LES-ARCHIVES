# WhatsApp Business — LES ARCHIVES

API Cloud de Meta. Les notifications (compte, recharge, achat) partent depuis le serveur.

## Variables

```
WHATSAPP_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_VERIFY_TOKEN=
WHATSAPP_WABA_ID=
WHATSAPP_GRAPH_VERSION=v21.0
WHATSAPP_TEMPLATE_WELCOME=
WHATSAPP_TEMPLATE_RECHARGE=
WHATSAPP_TEMPLATE_PURCHASE=
```

Obligatoires pour envoyer : `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`.

## Où les trouver

1. [developers.facebook.com](https://developers.facebook.com) → application Business.
2. Produit **WhatsApp** → **API Setup**.
3. **Phone number ID** et jeton (jeton système longue durée en production, pas le jeton temporaire de 24 h).
4. **WhatsApp Business Account ID** → `WHATSAPP_WABA_ID`.

Permissions du jeton : `whatsapp_business_messaging` et `whatsapp_business_management`.

## Webhook

URL : `https://<domaine>/api/webhooks/whatsapp`

Jeton de vérification : la même valeur que `WHATSAPP_VERIFY_TOKEN`.

Champ à abonner : `messages`.

Meta envoie un GET avec `hub.mode`, `hub.verify_token` et `hub.challenge`. La route renvoie le challenge si le jeton correspond.

## Modèles

Hors fenêtre de 24 h, Meta refuse le texte libre. Créer trois modèles **utilitaires** en français, puis mettre leur nom exact dans les variables :

| Variable | Paramètres du corps |
| --- | --- |
| `WHATSAPP_TEMPLATE_WELCOME` | prénom, identifiant |
| `WHATSAPP_TEMPLATE_RECHARGE` | montant FCFA, crédits ajoutés, nouveau solde |
| `WHATSAPP_TEMPLATE_PURCHASE` | nom du document, « 24 heures » ou « définitif » |

Sans nom de modèle, le serveur envoie un texte libre (utile seulement en test, dans une conversation déjà ouverte).

Le mot de passe n'est jamais un paramètre.

## Contrôle

Page admin : `/admin/whatsapp` (rôle ADMIN). Elle indique ce qui manque, sans afficher les jetons.
