-- Limpiar teléfonos vacíos y posibles duplicados históricos antes de imponer unicidad
UPDATE "customers" SET "phone" = NULL WHERE trim(COALESCE("phone", '')) = '';

WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY "phone" ORDER BY "createdAt" DESC, id ASC) AS rn
  FROM "customers"
  WHERE "phone" IS NOT NULL
)
UPDATE "customers"
SET "phone" = NULL
WHERE id IN (SELECT id FROM ranked WHERE rn > 1);

ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "avatarUrl" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "customers_phone_key" ON "customers"("phone");
