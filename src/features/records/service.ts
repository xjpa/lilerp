import type { Prisma, RecordKind } from "@prisma/client";
import { getDb } from "../../lib/db";
import { assertPermission, type Actor } from "../auth/permissions";
import { recordAudit } from "../history/service";
import { budgetSchema, recordSchema, recordTypes } from "./schema";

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

export function createRecord(actor: Actor, input: unknown) {
  const { kind, code, name, address, unit } = recordSchema.parse(input);
  assertPermission(actor, recordTypes[kind].permission);
  return getDb().$transaction(async (tx) => {
    const record = await tx.masterRecord.create({
      data: {
        kind, code, name,
        address: kind === "SITE" ? address : null,
        unit: kind === "MATERIAL" ? unit : null,
      },
    });
    await recordAudit(tx, {
      actorId: actor.id, action: "Created", entityType: kind,
      entityId: record.id, label: `${code} · ${name}`,
      changes: { code, name, address: record.address, unit: record.unit },
    });
    return record;
  });
}

export function archiveRecord(actor: Actor, id: string, kind: RecordKind) {
  assertPermission(actor, recordTypes[kind].permission);
  return getDb().$transaction(async (tx) => {
    const [record] = await tx.masterRecord.updateManyAndReturn({
      where: { id, kind, archivedAt: null },
      data: { archivedAt: new Date() },
    });
    if (record) await recordAudit(tx, {
      actorId: actor.id, action: "Archived", entityType: kind,
      entityId: record.id, label: `${record.code} · ${record.name}`,
      changes: { from: "Active", to: "Archived" },
    });
  });
}

export function saveBudget(actor: Actor, input: unknown) {
  assertPermission(actor, "manageBudgets");
  const { projectId, costCodeId, amount } = budgetSchema.parse(input);
  return getDb().$transaction(async (tx) => {
    await requireActiveRecord(tx, costCodeId, "COST_CODE");
    // Serialize changes for a project so the audit's previous amount stays accurate.
    const [project] = await tx.$queryRaw<{ documentNumber: string }[]>`
      SELECT "documentNumber" FROM "Project" WHERE "id" = ${projectId} FOR UPDATE
    `;
    if (!project) throw new UnavailableRecord("This project is no longer available.");
    const where = { projectId_costCodeId: { projectId, costCodeId } };
    const previous = await tx.projectBudget.findUnique({ where });
    if (previous?.amount.equals(amount)) return previous;
    const budget = await tx.projectBudget.upsert({
      where,
      create: { projectId, costCodeId, amount },
      update: { amount },
      include: { costCode: true },
    });
    await recordAudit(tx, {
      actorId: actor.id, action: "Set budget", entityType: "Project budget",
      entityId: `${projectId}/${costCodeId}`,
      label: `${project.documentNumber} · ${budget.costCode.code}`, projectId,
      changes: { previousAmount: previous?.amount.toFixed(2) ?? null, amount: budget.amount.toFixed(2), currency: "PHP" },
    });
    return budget;
  });
}
