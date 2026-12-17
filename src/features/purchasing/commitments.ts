import type { Prisma } from "@prisma/client";
import { getDb } from "../../lib/db";

export type Commitment = {
  costCodeId: string;
  code: string;
  name: string;
  budget: Prisma.Decimal | null;
  committed: Prisma.Decimal;
  candidate: Prisma.Decimal;
  projected: Prisma.Decimal;
  overBudget: boolean;
};

export function readCommitments(projectId: string, candidateId: string | null = null, db: Prisma.TransactionClient = getDb()) {
  // One query reads the current budget and the approved order lines from the same database snapshot.
  return db.$queryRaw<Commitment[]>`
    WITH spending AS (
      SELECT rl."costCodeId",
        SUM(CASE WHEN po."status" = 'APPROVED' THEN ROUND(ol."quantity" * ol."unitPrice", 2) ELSE 0 END) AS committed,
        SUM(CASE WHEN po."status" = 'SUBMITTED' AND po."id" = ${candidateId}::text
            THEN ROUND(ol."quantity" * ol."unitPrice", 2) ELSE 0 END) AS candidate
      FROM "PurchaseOrderLine" ol
      JOIN "PurchaseOrder" po ON po."id" = ol."orderId"
      JOIN "MaterialRequest" mr ON mr."id" = po."requestId"
      JOIN "MaterialRequestLine" rl ON rl."id" = ol."requestLineId"
      WHERE mr."projectId" = ${projectId}
        AND (po."status" = 'APPROVED' OR (po."status" = 'SUBMITTED' AND po."id" = ${candidateId}::text))
      GROUP BY rl."costCodeId"
    ), budgets AS (
      SELECT "costCodeId", "amount" FROM "ProjectBudget" WHERE "projectId" = ${projectId}
    )
    SELECT code."id" AS "costCodeId", code."code", code."name", budgets."amount" AS budget,
      COALESCE(spending.committed, 0::numeric) AS committed,
      COALESCE(spending.candidate, 0::numeric) AS candidate,
      COALESCE(spending.committed, 0::numeric) + COALESCE(spending.candidate, 0::numeric) AS projected,
      budgets."amount" IS NOT NULL AND
        COALESCE(spending.committed, 0::numeric) + COALESCE(spending.candidate, 0::numeric) > budgets."amount" AS "overBudget"
    FROM spending
    FULL JOIN budgets ON budgets."costCodeId" = spending."costCodeId"
    JOIN "MasterRecord" code ON code."id" = COALESCE(spending."costCodeId", budgets."costCodeId")
    ORDER BY code."code"
  `;
}
