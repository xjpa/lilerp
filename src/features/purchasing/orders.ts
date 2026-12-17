import { Prisma, type PurchasingStatus } from "@prisma/client";
import { getDb } from "../../lib/db";
import { assertPermission, type Actor } from "../auth/permissions";
import { nextDocumentNumber, recordAudit } from "../history/service";
import { requireActiveRecord } from "../records/service";
import { lockRequest, PurchasingError } from "./requests";
import { readCommitments } from "./commitments";
import { orderInput, reviewInput } from "./schema";

export type OrderLineAmount = { quantity: Prisma.Decimal.Value; unitPrice: Prisma.Decimal.Value };

export function lineAmount(line: OrderLineAmount) {
  return new Prisma.Decimal(line.quantity).mul(line.unitPrice).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

export function orderAmount(lines: OrderLineAmount[]) {
  return lines.reduce((total, line) => total.plus(lineAmount(line)), new Prisma.Decimal(0));
}

export function listOrders() {
  return getDb().purchaseOrder.findMany({
    include: { supplier: true, request: { include: { project: true } }, lines: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
}

export function findOrder(id: string) {
  return getDb().purchaseOrder.findUnique({
    where: { id },
    include: {
      author: { select: { name: true } },
      reviewer: { select: { name: true } },
      submitter: { select: { name: true } },
      supplier: true,
      request: { include: { project: true } },
      lines: { include: { requestLine: { include: { material: true, costCode: true } } }, orderBy: { id: "asc" } },
    },
  });
}

export function ordersForRequest(requestId: string) {
  return getDb().purchaseOrder.findMany({
    where: { requestId },
    select: { id: true, documentNumber: true, status: true, lines: true },
    orderBy: { createdAt: "asc" },
  });
}

export function saveOrder(actor: Actor, requestId: string, orderId: string | null, input: unknown) {
  assertPermission(actor, "manageOrders");
  const data = orderInput.parse(input);
  return getDb().$transaction(async tx => {
    // All order changes lock the source request first.
    const request = await lockRequest(tx, requestId);
    if (request.status !== "APPROVED") throw new PurchasingError("Purchase orders require an approved material request.");
    const previous = orderId ? await tx.purchaseOrder.findUnique({ where: { id: orderId } }) : null;
    if (orderId && (!previous || previous.requestId !== requestId || previous.authorId !== actor.id ||
      !["DRAFT", "REJECTED"].includes(previous.status))) {
      throw new PurchasingError("Only the author can edit a draft or rejected order for this request.");
    }
    await requireActiveRecord(tx, data.supplierId, "SUPPLIER");
    const requestLines = new Map(request.lines.map(line => [line.id, line]));
    for (const line of data.lines) {
      const source = requestLines.get(line.requestLineId);
      if (!source || source.quantity.lt(line.quantity)) {
        throw new PurchasingError("Order quantities must refer to lines on this request and stay within the requested quantities.");
      }
    }

    const order = previous
      ? await tx.purchaseOrder.update({ where: { id: previous.id }, data: {
        supplierId: data.supplierId, lines: { deleteMany: {}, create: data.lines },
      } })
      : await tx.purchaseOrder.create({ data: {
        documentNumber: await nextDocumentNumber(tx, "PO"), requestId, authorId: actor.id,
        supplierId: data.supplierId, lines: { create: data.lines },
      } });
    await recordAudit(tx, {
      actorId: actor.id, action: previous ? "Updated" : "Created", entityType: "Purchase order",
      entityId: order.id, label: order.documentNumber, projectId: request.projectId,
      changes: { lineCount: data.lines.length, amount: orderAmount(data.lines).toFixed(2), currency: "PHP" },
    });
    return order;
  });
}

type QuantityOrder = {
  status: PurchasingStatus;
  lines: { requestLineId: string; quantity: Prisma.Decimal }[];
};

export function requestQuantities(orders: QuantityOrder[]) {
  const quantities = new Map<string, { submitted: Prisma.Decimal; approved: Prisma.Decimal }>();
  for (const order of orders) {
    if (order.status !== "SUBMITTED" && order.status !== "APPROVED") continue;
    const key = order.status === "SUBMITTED" ? "submitted" : "approved";
    for (const line of order.lines) {
      const entry = quantities.get(line.requestLineId) ?? { submitted: new Prisma.Decimal(0), approved: new Prisma.Decimal(0) };
      entry[key] = entry[key].plus(line.quantity);
      quantities.set(line.requestLineId, entry);
    }
  }
  return quantities;
}

async function changeOrderContext(tx: Prisma.TransactionClient, id: string) {
  const source = await tx.purchaseOrder.findUnique({ where: { id }, select: { requestId: true } });
  if (!source) throw new PurchasingError("This purchase order is unavailable.");
  const request = await lockRequest(tx, source.requestId);
  const order = await tx.purchaseOrder.findUniqueOrThrow({ where: { id }, include: { lines: true } });
  return { request, order };
}

export function changeOrder(actor: Actor, id: string, operation: "submit" | "withdraw") {
  assertPermission(actor, "manageOrders");
  return getDb().$transaction(async tx => {
    const { request, order } = await changeOrderContext(tx, id);
    if (order.authorId !== actor.id) throw new PurchasingError("Only the author can submit or withdraw this order.");
    const submitting = operation === "submit";
    if (submitting ? !["DRAFT", "REJECTED"].includes(order.status) : order.status !== "SUBMITTED") {
      throw new PurchasingError("This order can no longer do that. Refresh and check its status.");
    }

    if (submitting) {
      if (request.status !== "APPROVED") throw new PurchasingError("This material request is no longer approved.");
      await requireActiveRecord(tx, order.supplierId, "SUPPLIER");
      const otherOrders = await tx.purchaseOrder.findMany({
        where: { requestId: request.id, id: { not: id }, status: { in: ["SUBMITTED", "APPROVED"] } },
        include: { lines: true },
      });
      const allocated = requestQuantities(otherOrders);
      const requestLines = new Map(request.lines.map(line => [line.id, line]));
      for (const line of order.lines) {
        const source = requestLines.get(line.requestLineId);
        if (!source) throw new PurchasingError("An order line doesn’t belong to the request.");
        const used = allocated.get(source.id);
        const remaining = used ? source.quantity.minus(used.approved).minus(used.submitted) : source.quantity;
        if (line.quantity.gt(remaining)) {
          throw new PurchasingError(`A line exceeds the amount still available to order (${remaining.toString()} ${source.unit}). Review the request and revise the draft.`);
        }
      }
    }

    const status = submitting ? "SUBMITTED" : "DRAFT";
    await tx.purchaseOrder.update({ where: { id }, data: {
      status, submitterId: submitting ? actor.id : null, submittedAt: submitting ? new Date() : null,
      reviewerId: null, reviewedAt: null, reviewNote: null,
    } });
    await recordAudit(tx, {
      actorId: actor.id, action: submitting ? "Submitted" : "Withdrawn", entityType: "Purchase order",
      entityId: id, label: order.documentNumber, projectId: request.projectId,
      changes: { from: order.status, to: status },
    });
  });
}

export function reviewOrder(actor: Actor, id: string, input: unknown) {
  assertPermission(actor, "reviewPurchases");
  const { decision, reason } = reviewInput.parse(input);
  return getDb().$transaction(async tx => {
    const { request, order } = await changeOrderContext(tx, id);
    if (order.status !== "SUBMITTED") throw new PurchasingError("Only a submitted purchase order can be reviewed.");
    if (actor.id === order.submitterId) throw new PurchasingError("A different user must review this purchase order.");
    const approving = decision === "approve";
    let budgetWarnings: string[] = [];
    if (approving) {
      await requireActiveRecord(tx, order.supplierId, "SUPPLIER");
      // Match budget updates' project lock so simultaneous approvals see each other's commitments.
      await tx.$queryRaw`SELECT "id" FROM "Project" WHERE "id" = ${request.projectId} FOR UPDATE`;
      const forecast = await readCommitments(request.projectId, id, tx);
      budgetWarnings = forecast.filter(row => row.candidate.gt(0) && (row.overBudget || row.budget === null)).map(row => row.code);
    }
    const status = approving ? "APPROVED" : "REJECTED";
    await tx.purchaseOrder.update({ where: { id }, data: {
      status, reviewerId: actor.id, reviewedAt: new Date(), reviewNote: reason || null,
    } });
    await recordAudit(tx, {
      actorId: actor.id, action: approving ? "Approved" : "Rejected", entityType: "Purchase order",
      entityId: id, label: order.documentNumber, projectId: request.projectId,
      changes: {
        from: order.status, to: status, reason: reason || null,
        amount: orderAmount(order.lines).toFixed(2), currency: "PHP", budgetWarnings: budgetWarnings.join(", ") || null,
      },
    });
  });
}
