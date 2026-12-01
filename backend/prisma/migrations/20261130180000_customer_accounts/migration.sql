ALTER TYPE "UserRole" ADD VALUE 'CLIENTE';

ALTER TABLE "customers"
ADD COLUMN "passwordHash" TEXT;

CREATE TABLE "customer_activation_codes" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "issuedByUserId" TEXT,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_activation_codes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "customer_activation_codes_codeHash_key"
ON "customer_activation_codes"("codeHash");

CREATE INDEX "customer_activation_codes_customerId_usedAt_idx"
ON "customer_activation_codes"("customerId", "usedAt");

CREATE INDEX "customer_activation_codes_expiresAt_idx"
ON "customer_activation_codes"("expiresAt");

ALTER TABLE "customer_activation_codes"
ADD CONSTRAINT "customer_activation_codes_customerId_fkey"
FOREIGN KEY ("customerId") REFERENCES "customers"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "customer_activation_codes"
ADD CONSTRAINT "customer_activation_codes_issuedByUserId_fkey"
FOREIGN KEY ("issuedByUserId") REFERENCES "users"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
