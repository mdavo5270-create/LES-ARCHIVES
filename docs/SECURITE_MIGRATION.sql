-- À exécuter UNE FOIS dans l'éditeur SQL Supabase (ou via prisma migrate), après `prisma db push`
-- qui ajoute User."tokenVersion" et User."lastTotpStep".

-- 1) Row Level Security : l'application accède à la base uniquement via Prisma (rôle postgres,
--    qui contourne RLS). Activer RLS SANS politique ferme l'accès au Data API Supabase
--    (clé publique "anon"/"publishable") sur toutes les tables.
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT LIKE '\_prisma%' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;

-- 2) Intégrité du portefeuille : jamais de solde négatif, même en cas de bug applicatif.
ALTER TABLE "User" ADD CONSTRAINT user_credits_non_negative CHECK ("credits" >= 0);

-- 3) Un chat Telegram ne peut être lié qu'à un seul compte.
--    (Si cette commande échoue, des doublons existent : les corriger d'abord.)
--    SELECT "telegramChatId", count(*) FROM "User" WHERE "telegramChatId" IS NOT NULL GROUP BY 1 HAVING count(*) > 1;
CREATE UNIQUE INDEX IF NOT EXISTS user_telegram_chat_unique ON "User" ("telegramChatId") WHERE "telegramChatId" IS NOT NULL;

-- 4) Une référence de paiement ne peut justifier qu'une recharge active.
CREATE UNIQUE INDEX IF NOT EXISTS recharge_payment_ref_unique
  ON "Recharge" ("paymentRef") WHERE "paymentRef" IS NOT NULL AND "status" IN ('PENDING', 'APPROVED');

-- 5) Contrôle de cohérence à lancer régulièrement : doit retourner 0 ligne.
--    SELECT u.id, u.credits, COALESCE(SUM(t.amount),0) AS ledger
--    FROM "User" u LEFT JOIN "Transaction" t ON t."userId" = u.id AND t.status = 'COMPLETED'
--    GROUP BY u.id HAVING u.credits <> COALESCE(SUM(t.amount),0);
