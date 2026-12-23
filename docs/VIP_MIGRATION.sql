-- LES ARCHIVES — table Sites VIP (à exécuter une fois sur Supabase SQL Editor)
-- Idempotent : peut être relancé sans erreur.

CREATE TABLE IF NOT EXISTS "VipSite" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS "VipSite_slug_key" ON "VipSite"("slug");

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "vipSiteId" TEXT;

DO $$ BEGIN
  ALTER TABLE "User"
    ADD CONSTRAINT "User_vipSiteId_fkey"
    FOREIGN KEY ("vipSiteId") REFERENCES "VipSite"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS "User_vipSiteId_idx" ON "User"("vipSiteId");
