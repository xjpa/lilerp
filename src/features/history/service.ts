import type { Prisma } from "@prisma/client";
import { getDb } from "../../lib/db";

export async function nextDocumentNumber(tx: Prisma.TransactionClient, prefix: string) {
  const [counter] = await tx.$queryRaw<{ lastNumber: number }[]>`
    INSERT INTO "DocumentCounter" ("prefix", "lastNumber") VALUES (${prefix}, 1)
    ON CONFLICT ("prefix") DO UPDATE SET "lastNumber" = "DocumentCounter"."lastNumber" + 1
    RETURNING "lastNumber"
  `;
  return `${prefix}-${String(counter.lastNumber).padStart(6, "0")}`;
}

type AuditInput = {
  actorId: string;
  action: "Created" | "Archived" | "Set budget" | "Updated" | "Submitted" | "Withdrawn" | "Approved" | "Rejected";
  entityType: string;
  entityId: string;
  label: string;
  projectId?: string;
  changes: Prisma.InputJsonObject;
};

export function recordAudit(tx: Prisma.TransactionClient, data: AuditInput) {
  return tx.auditEvent.create({ data });
}

export function listAuditEvents(projectId?: string, before?: { occurredAt: Date; id: string }) {
  return getDb().auditEvent.findMany({
    where: {
      projectId,
      ...(before && { OR: [
        { occurredAt: { lt: before.occurredAt } },
        { occurredAt: before.occurredAt, id: { lt: before.id } },
      ] }),
    },
    include: { actor: { select: { name: true } } },
    orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
    take: 51,
  });
}
