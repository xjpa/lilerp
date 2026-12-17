import type { Prisma } from "@prisma/client";
import { getDb } from "../../lib/db";
import { assertPermission, type Actor } from "../auth/permissions";
import { nextDocumentNumber, recordAudit } from "../history/service";
import { requireActiveRecord } from "../records/service";
import { requestInput, reviewInput } from "./schema";

export class PurchasingError extends Error {}

export function listRequests() {
  return getDb().materialRequest.findMany({
    include: { project: { select: { name: true, code: true } } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
}

export function findRequest(id: string) {
  return getDb().materialRequest.findUnique({
    where: { id },
    include: {
      project: { select: { name: true, code: true } },
      author: { select: { name: true } },
      submitter: { select: { name: true } },
      reviewer: { select: { name: true } },
      lines: { include: { material: true, costCode: true }, orderBy: { id: "asc" } },
    },
  });
}

export async function lockRequest(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT "id" FROM "MaterialRequest" WHERE "id" = ${id} FOR UPDATE`;
  const request = await tx.materialRequest.findUnique({ where: { id }, include: { lines: true } });
  if (!request) throw new PurchasingError("This material request is unavailable.");
  return request;
}

export function saveRequest(actor: Actor, requestId: string | null, input: unknown) {
  assertPermission(actor, "manageRequests");
  const data = requestInput.parse(input);
  return getDb().$transaction(async tx => {
    const previous = requestId ? await lockRequest(tx, requestId) : null;
    if (previous && (previous.authorId !== actor.id || !["DRAFT", "REJECTED"].includes(previous.status))) {
      throw new PurchasingError("Only the author can edit a draft or rejected request.");
    }
    if (previous && previous.projectId !== data.projectId) throw new PurchasingError("The project cannot change after creation.");
    if (!await tx.project.findUnique({ where: { id: data.projectId }, select: { id: true } })) {
      throw new PurchasingError("Choose an existing project.");
    }

    const lines = [];
    for (const line of data.lines) {
      await requireActiveRecord(tx, line.materialId, "MATERIAL");
      await requireActiveRecord(tx, line.costCodeId, "COST_CODE");
      const material = await tx.masterRecord.findUniqueOrThrow({ where: { id: line.materialId } });
      if (!material.unit) throw new PurchasingError("The material needs a base unit.");
      lines.push({ ...line, unit: material.unit });
    }

    const request = previous
      ? await tx.materialRequest.update({ where: { id: previous.id }, data: {
        note: data.note, lines: { deleteMany: {}, create: lines },
      } })
      : await tx.materialRequest.create({ data: {
        documentNumber: await nextDocumentNumber(tx, "MR"), projectId: data.projectId, authorId: actor.id,
        note: data.note, lines: { create: lines },
      } });
    await recordAudit(tx, {
      actorId: actor.id, action: previous ? "Updated" : "Created", entityType: "Material request",
      entityId: request.id, label: request.documentNumber, projectId: request.projectId,
      changes: { lineCount: lines.length, status: request.status },
    });
    return request;
  });
}

export function changeRequest(actor: Actor, id: string, operation: "submit" | "withdraw") {
  assertPermission(actor, "manageRequests");
  return getDb().$transaction(async tx => {
    const request = await lockRequest(tx, id);
    if (request.authorId !== actor.id) throw new PurchasingError("Only the author can submit or withdraw this request.");
    const submitting = operation === "submit";
    if (submitting ? !["DRAFT", "REJECTED"].includes(request.status) : request.status !== "SUBMITTED") {
      throw new PurchasingError("This request can no longer do that. Refresh and check its status.");
    }
    if (submitting) {
      for (const line of request.lines) {
        await requireActiveRecord(tx, line.materialId, "MATERIAL");
        await requireActiveRecord(tx, line.costCodeId, "COST_CODE");
      }
    }

    const status = submitting ? "SUBMITTED" : "DRAFT";
    await tx.materialRequest.update({ where: { id }, data: {
      status, submitterId: submitting ? actor.id : null, submittedAt: submitting ? new Date() : null,
      reviewerId: null, reviewedAt: null, reviewNote: null,
    } });
    await recordAudit(tx, {
      actorId: actor.id, action: submitting ? "Submitted" : "Withdrawn", entityType: "Material request",
      entityId: id, label: request.documentNumber, projectId: request.projectId,
      changes: { from: request.status, to: status },
    });
  });
}

export function reviewRequest(actor: Actor, id: string, input: unknown) {
  assertPermission(actor, "reviewPurchases");
  const { decision, reason } = reviewInput.parse(input);
  return getDb().$transaction(async tx => {
    const request = await lockRequest(tx, id);
    if (request.status !== "SUBMITTED") throw new PurchasingError("Only a submitted request can be reviewed.");
    if (actor.id === request.submitterId) throw new PurchasingError("A different user must review this request.");
    if (decision === "approve") {
      for (const line of request.lines) {
        await requireActiveRecord(tx, line.materialId, "MATERIAL");
        await requireActiveRecord(tx, line.costCodeId, "COST_CODE");
      }
    }
    const status = decision === "approve" ? "APPROVED" : "REJECTED";
    await tx.materialRequest.update({ where: { id }, data: {
      status, reviewerId: actor.id, reviewedAt: new Date(), reviewNote: reason || null,
    } });
    await recordAudit(tx, {
      actorId: actor.id, action: status === "APPROVED" ? "Approved" : "Rejected", entityType: "Material request",
      entityId: id, label: request.documentNumber, projectId: request.projectId,
      changes: { from: request.status, to: status, reason: reason || null },
    });
  });
}
