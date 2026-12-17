BEGIN;
-- CreateEnum
CREATE TYPE "RecordKind" AS ENUM ('CUSTOMER', 'SUPPLIER', 'MATERIAL', 'SITE', 'COST_CODE');

-- CreateTable
CREATE TABLE "MasterRecord" (
    "id" TEXT NOT NULL,
    "kind" "RecordKind" NOT NULL,
    "code" VARCHAR(24) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "address" VARCHAR(240),
    "unit" VARCHAR(24),
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "MasterRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectBudget" (
    "projectId" TEXT NOT NULL,
    "costCodeId" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "ProjectBudget_pkey" PRIMARY KEY ("projectId","costCodeId")
);

-- Copy legacy names and addresses before replacing those columns.
INSERT INTO "MasterRecord" ("id", "kind", "code", "name")
SELECT 'customer-' || md5("customerName"), 'CUSTOMER',
       'LEGACY-' || row_number() OVER (ORDER BY "customerName"), "customerName"
FROM (SELECT DISTINCT "customerName" FROM "Project") AS customers;

INSERT INTO "MasterRecord" ("id", "kind", "code", "name", "address")
SELECT 'site-' || md5(jsonb_build_array("siteName", "siteAddress")::text), 'SITE',
       'LEGACY-' || row_number() OVER (ORDER BY "siteName", "siteAddress"), "siteName", "siteAddress"
FROM (SELECT DISTINCT "siteName", "siteAddress" FROM "Project") AS sites;

ALTER TABLE "Project" ADD COLUMN "customerId" TEXT, ADD COLUMN "siteId" TEXT;
UPDATE "Project" SET
  "customerId" = 'customer-' || md5("customerName"),
  "siteId" = 'site-' || md5(jsonb_build_array("siteName", "siteAddress")::text);
ALTER TABLE "Project"
  ALTER COLUMN "customerId" SET NOT NULL,
  ALTER COLUMN "siteId" SET NOT NULL,
  DROP COLUMN "customerName",
  DROP COLUMN "siteName",
  DROP COLUMN "siteAddress";

ALTER TABLE "ProjectBudget" ADD CONSTRAINT "ProjectBudget_nonnegative" CHECK ("amount" >= 0);

-- CreateIndex
CREATE UNIQUE INDEX "MasterRecord_kind_code_key" ON "MasterRecord"("kind", "code");

-- CreateIndex
CREATE INDEX "ProjectBudget_costCodeId_idx" ON "ProjectBudget"("costCodeId");

-- CreateIndex
CREATE INDEX "Project_customerId_idx" ON "Project"("customerId");

-- CreateIndex
CREATE INDEX "Project_siteId_idx" ON "Project"("siteId");

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "MasterRecord"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "MasterRecord"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectBudget" ADD CONSTRAINT "ProjectBudget_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectBudget" ADD CONSTRAINT "ProjectBudget_costCodeId_fkey" FOREIGN KEY ("costCodeId") REFERENCES "MasterRecord"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
COMMIT;
