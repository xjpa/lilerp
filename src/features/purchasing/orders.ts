import { Prisma } from "@prisma/client";
import { getDb } from "../../lib/db";
import { assertPermission, type Actor } from "../auth/permissions";
import { nextDocumentNumber, recordAudit } from "../history/service";
import { requireActiveRecord } from "../records/service";
import { lockRequest, PurchasingError } from "./requests";
import { orderInput } from "./schema";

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
