import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb } from "../src/lib/db";
import { type Actor } from "../src/features/auth/permissions";
import { createProject } from "../src/features/projects/service";
import { saveBudget } from "../src/features/records/service";
import { readCommitments } from "../src/features/purchasing/commitments";
import { changeOrder, orderAmount, reviewOrder, saveOrder } from "../src/features/purchasing/orders";
import { changeRequest, findRequest, reviewRequest, saveRequest } from "../src/features/purchasing/requests";

const tag = `TEST-${randomUUID().slice(0, 8).toUpperCase()}`;
const manager: Actor = { id: randomUUID(), role: "PROJECT_MANAGER" };
const reviewer: Actor = { id: randomUUID(), role: "ADMIN" };
const purchaser: Actor = { id: randomUUID(), role: "PURCHASER" };
let projectId: string;
let materialId: string;
let costCodeId: string;
let supplierId: string;

async function draftRequest() {
  return saveRequest(manager, null, {
    projectId, note: "Concrete work", lines: [{ materialId, costCodeId, quantity: "100" }],
  });
}

async function approvedRequest() {
  const request = await draftRequest();
  await changeRequest(manager, request.id, "submit");
  await reviewRequest(reviewer, request.id, { decision: "approve", reason: "" });
  return (await findRequest(request.id))!;
}

describe.skipIf(process.env.RUN_DB_TESTS !== "1")("purchasing workflows in PostgreSQL", () => {
  beforeAll(async () => {
    const db = getDb();
    for (const actor of [manager, purchaser, reviewer]) {
      await db.user.create({ data: { ...actor, name: actor.role, email: `${actor.id}@test.example` } });
    }
    const customer = await db.masterRecord.create({ data: { kind: "CUSTOMER", code: tag, name: "Test customer" } });
    const site = await db.masterRecord.create({ data: { kind: "SITE", code: tag, name: "Test site", address: "Manila" } });
    const material = await db.masterRecord.create({ data: { kind: "MATERIAL", code: tag, name: "Cement", unit: "bag" } });
    const code = await db.masterRecord.create({ data: { kind: "COST_CODE", code: tag, name: "Concrete" } });
    const supplier = await db.masterRecord.create({ data: { kind: "SUPPLIER", code: tag, name: "Test supplier" } });
    materialId = material.id;
    costCodeId = code.id;
    supplierId = supplier.id;
    const project = await createProject(manager, {
      code: tag, name: "Purchasing test project", status: "ACTIVE", customerId: customer.id, siteId: site.id,
    });
    projectId = project.id;
    await saveBudget(manager, { projectId, costCodeId, amount: "20000.00" });
  });

  afterAll(async () => {
    const db = getDb();
    const actorIds = [manager.id, reviewer.id, purchaser.id];
    await db.auditEvent.deleteMany({ where: { actorId: { in: actorIds } } });
    if (projectId) {
      await db.purchaseOrder.deleteMany({ where: { request: { projectId } } });
      await db.materialRequest.deleteMany({ where: { projectId } });
      await db.project.delete({ where: { id: projectId } });
    }
    await db.masterRecord.deleteMany({ where: { code: tag } });
    await db.user.deleteMany({ where: { id: { in: actorIds } } });
    await db.$disconnect();
  });

  it("enforces request ownership and review, and lets an author revise and resubmit", async () => {
    const request = await draftRequest();
    const detail = await findRequest(request.id);
    const input = { supplierId, lines: [{ requestLineId: detail!.lines[0].id, quantity: "100", unitPrice: "250" }] };
    await expect(saveOrder(purchaser, request.id, null, input)).rejects.toThrow("approved material request");
    await changeRequest(manager, request.id, "submit");
    await expect(reviewRequest(manager, request.id, { decision: "approve", reason: "" })).rejects.toThrow("different user");
    await changeRequest(manager, request.id, "withdraw");
    await changeRequest(manager, request.id, "submit");
    await reviewRequest(reviewer, request.id, { decision: "reject", reason: "Confirm site needs" });
    await saveRequest(manager, request.id, {
      projectId, note: "Confirmed", lines: [{ materialId, costCodeId, quantity: "90" }],
    });
    await changeRequest(manager, request.id, "submit");
    await reviewRequest(reviewer, request.id, { decision: "approve", reason: "" });
    expect((await findRequest(request.id))?.lines[0].quantity.toString()).toBe("90");
    await expect(changeRequest(manager, request.id, "withdraw")).rejects.toThrow("can no longer");
  });

  it("serializes competing submissions and commits spending only after approval", async () => {
    const request = await approvedRequest();
    const line = request.lines[0];
    const input = (quantity: string) => ({ supplierId, lines: [{ requestLineId: line.id, quantity, unitPrice: "250.00" }] });
    const drafts = await Promise.all([saveOrder(purchaser, request.id, null, input("60")), saveOrder(purchaser, request.id, null, input("60"))]);
    const submitted = await Promise.allSettled(drafts.map(order => changeOrder(purchaser, order.id, "submit")));
    expect(submitted.filter(result => result.status === "fulfilled")).toHaveLength(1);
    expect(submitted.find(result => result.status === "rejected")).toMatchObject({ reason: expect.objectContaining({ message: expect.stringContaining("40 bag") }) });

    const winner = drafts[submitted.findIndex(result => result.status === "fulfilled")];
    const rest = await saveOrder(purchaser, request.id, null, input("40"));
    await changeOrder(purchaser, rest.id, "submit");
    expect((await readCommitments(projectId))[0].committed.toFixed(2)).toBe("0.00");
    await reviewOrder(manager, winner.id, { decision: "approve", reason: "" });
    const [forecast] = await readCommitments(projectId, rest.id);
    expect(forecast.projected.toFixed(2)).toBe("25000.00");
    expect(forecast.overBudget).toBe(true);
    await reviewOrder(manager, rest.id, { decision: "approve", reason: "Proceed for site schedule" });

    expect((await readCommitments(projectId))[0].committed.toFixed(2)).toBe("25000.00");
    await expect(reviewOrder(manager, rest.id, { decision: "approve", reason: "" })).rejects.toThrow("submitted purchase order");
    expect(await getDb().auditEvent.count({ where: { entityId: rest.id, action: "Approved" } })).toBe(1);
    expect(orderAmount([{ quantity: "0.125", unitPrice: "0.20" }]).toFixed(2)).toBe("0.03");
  });

  it("frees reserved quantities on rejection and prevents even an administrator approving their own order", async () => {
    const request = await approvedRequest();
    const input = { supplierId, lines: [{ requestLineId: request.lines[0].id, quantity: "100", unitPrice: "250" }] };
    const first = await saveOrder(reviewer, request.id, null, input);
    const second = await saveOrder(purchaser, request.id, null, input);
    await changeOrder(reviewer, first.id, "submit");
    await expect(reviewOrder(reviewer, first.id, { decision: "approve", reason: "" })).rejects.toThrow("different user");
    await expect(changeOrder(purchaser, second.id, "submit")).rejects.toThrow("0 bag");
    await reviewOrder(manager, first.id, { decision: "reject", reason: "Different supplier needed" });
    await changeOrder(purchaser, second.id, "submit");
    await changeOrder(purchaser, second.id, "withdraw");
    const revised = await saveOrder(reviewer, request.id, first.id, input);
    await changeOrder(reviewer, revised.id, "submit");
    expect((await getDb().purchaseOrder.findUniqueOrThrow({ where: { id: first.id } })).status).toBe("SUBMITTED");
  });
});
