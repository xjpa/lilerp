import "dotenv/config";
import { getDb } from "../src/lib/db";
import { projectSchema } from "../src/features/projects/schema";

import { nextDocumentNumber } from "../src/features/history/service";
import { seedAccounts } from "./seed-accounts";

const projects = [
  {
    code: "PRJ-001", name: "Santos family residence", customerName: "Santos family",
    description: "Construction of a two-storey residence. This fictional job will be used for the purchasing and cement-delivery exercises.",
    status: "ACTIVE", siteName: "Santos job site", siteAddress: "Marikina City, Metro Manila",
  },
  {
    code: "PRJ-002", name: "Riverside office fit-out", customerName: "Riverside Trading",
    description: "Interior fit-out of a small commercial office, including partitions, finishes, and electrical work.",
    status: "PLANNED", siteName: "Riverside office", siteAddress: "Pasig City, Metro Manila",
  },
];

async function main() {
  await seedAccounts();
  const db = getDb();
  for (const { customerName, siteName, siteAddress, ...input } of projects) {
    if (await db.project.findUnique({ where: { code: input.code } })) continue;
    const customer = await db.masterRecord.upsert({
      where: { kind_code: { kind: "CUSTOMER", code: input.code } },
      create: { kind: "CUSTOMER", code: input.code, name: customerName }, update: {},
    });
    const site = await db.masterRecord.upsert({
      where: { kind_code: { kind: "SITE", code: input.code } },
      create: { kind: "SITE", code: input.code, name: siteName, address: siteAddress }, update: {},
    });
    const data = projectSchema.parse({ ...input, customerId: customer.id, siteId: site.id });
    await db.$transaction(async (tx) => {
      const documentNumber = await nextDocumentNumber(tx, "PRJ");
      await tx.project.upsert({ where: { code: data.code }, create: { ...data, documentNumber }, update: {} });
    });
  }

  const demoRecords = [
    { kind: "SUPPLIER", code: "SUP-001", name: "Metro Building Supply" },
    { kind: "MATERIAL", code: "MAT-001", name: "Portland cement", unit: "bag" },
    { kind: "COST_CODE", code: "03-100", name: "Concrete materials" },
    { kind: "COST_CODE", code: "03-200", name: "Concrete labor" },
  ] as const;
  for (const record of demoRecords) {
    await db.masterRecord.upsert({
      where: { kind_code: { kind: record.kind, code: record.code } },
      create: record,
      update: {},
    });
  }
  console.log("Demo projects are ready. Existing projects were preserved.");
}

main().catch(error => {
  console.error("Could not seed the database:", error);
  process.exitCode = 1;
}).finally(async () => { await getDb().$disconnect(); });
