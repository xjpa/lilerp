import type { Prisma, RecordKind } from "@prisma/client";
import { getDb } from "../../lib/db";
import { budgetSchema, recordSchema } from "./schema";

export class UnavailableRecord extends Error {}

export function listRecords(kind: RecordKind, includeArchived = false) {
  return getDb().masterRecord.findMany({
    where: { kind, ...(includeArchived ? {} : { archivedAt: null }) },
    orderBy: [{ name: "asc" }, { code: "asc" }],
  });
}

export async function requireActiveRecord(tx: Prisma.TransactionClient, id: string, kind: RecordKind) {
  // Hold a shared row lock so archive cannot race with a new reference.
  const records = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "MasterRecord"
    WHERE "id" = ${id} AND "kind" = ${kind}::"RecordKind" AND "archivedAt" IS NULL
    FOR SHARE
  `;
  if (!records.length) throw new UnavailableRecord("Choose an active record of the correct type.");
}

export function createRecord(input: unknown) {
  const { kind, code, name, address, unit } = recordSchema.parse(input);
  return getDb().masterRecord.create({
    data: {
      kind, code, name,
      address: kind === "SITE" ? address : null,
      unit: kind === "MATERIAL" ? unit : null,
    },
  });
}

export function archiveRecord(id: string, kind: RecordKind) {
  return getDb().masterRecord.updateMany({
    where: { id, kind, archivedAt: null },
    data: { archivedAt: new Date() },
  });
}

export function saveBudget(input: unknown) {
  const { projectId, costCodeId, amount } = budgetSchema.parse(input);
  return getDb().$transaction(async (tx) => {
    await requireActiveRecord(tx, costCodeId, "COST_CODE");
    return tx.projectBudget.upsert({
      where: { projectId_costCodeId: { projectId, costCodeId } },
      create: { projectId, costCodeId, amount },
      update: { amount },
    });
  });
}
