import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { archiveRecord, saveBudget, UnavailableRecord } from "../src/features/records/service";
import { getDb } from "../src/lib/db";
import { createProject, findProject, listProjects } from "../src/features/projects/service";

const enabled = process.env.RUN_DB_TESTS === "1";
const codes = [`TEST-${randomUUID().slice(0, 12)}`, `TEST-${randomUUID().slice(0, 12)}`].map(code => code.toUpperCase());
const actor = { id: randomUUID(), role: "ADMIN" } as const;
const data = { name: "Integration test job", customerId: "", siteId: "", status: "PLANNED", description: "Temporary test record" };

describe.skipIf(!enabled)("project persistence in PostgreSQL", () => {
  beforeAll(async () => {
    const db = getDb();
    await db.user.create({ data: { ...actor, email: `${actor.id}@test.example`, name: "Test administrator" } });
    const customer = await db.masterRecord.create({ data: { kind: "CUSTOMER", code: codes[0], name: "Test customer" } });
    const site = await db.masterRecord.create({ data: { kind: "SITE", code: codes[0], name: "Test site", address: "Test address" } });
    data.customerId = customer.id;
    data.siteId = site.id;
  });

  afterAll(async () => {
    await getDb().auditEvent.deleteMany({ where: { actorId: actor.id } });
    await getDb().user.deleteMany({ where: { id: actor.id } });
    await getDb().project.deleteMany({ where: { code: { in: codes } } });
    await getDb().masterRecord.deleteMany({ where: { id: { in: [data.customerId, data.siteId] } } });
    await getDb().$disconnect();
  });

  it("persists and reloads a project through its internal ID", async () => {
    const created = await createProject(actor, { ...data, code: codes[0] });
    expect(await findProject(created.id)).toMatchObject({ id: created.id, code: codes[0], site: { id: data.siteId, name: "Test site" } });
    expect((await listProjects()).some(project => project.id === created.id)).toBe(true);
    expect(await findProject("not-an-existing-project")).toBeNull();
  });

  it("allows only one of two concurrent submissions of the same code", async () => {
    const results = await Promise.allSettled([
      createProject(actor, { ...data, code: codes[1].toLowerCase() }),
      createProject(actor, { ...data, code: codes[1] }),
    ]);
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
    const failure = results.find(result => result.status === "rejected");
    expect(failure?.status === "rejected" && failure.reason.code).toBe("P2002");
    expect(await getDb().project.count({ where: { code: codes[1] } })).toBe(1);
  });
  it("logs one event per successful project and allocates unique document numbers", async () => {
    const projects = await getDb().project.findMany({ where: { code: { in: codes } } });
    const events = await getDb().auditEvent.findMany({ where: { actorId: actor.id, entityType: "Project" } });
    expect(projects).toHaveLength(2);
    expect(new Set(projects.map(project => project.documentNumber)).size).toBe(2);
    expect(events.map(event => event.entityId).sort()).toEqual(projects.map(project => project.id).sort());
  });

  it("preserves old links when a source record is archived and rejects new links", async () => {
    const project = await getDb().project.findUniqueOrThrow({ where: { code: codes[0] } });
    await archiveRecord(actor, data.customerId, "CUSTOMER");
    expect((await findProject(project.id))?.customer.archivedAt).toBeInstanceOf(Date);
    await expect(createProject(actor, { ...data, code: "TEST-ARCHIVED" })).rejects.toBeInstanceOf(UnavailableRecord);
  });

  it("stores exact budget amounts and audits actual changes only", async () => {
    const db = getDb();
    const project = await db.project.findUniqueOrThrow({ where: { code: codes[0] } });
    const costCode = await db.masterRecord.create({ data: { kind: "COST_CODE", code: codes[0], name: "Test cost" } });
    try {
      const input = { projectId: project.id, costCodeId: costCode.id, amount: "1234.57" };
      await saveBudget(actor, input);
      await saveBudget(actor, input);
      const saved = await saveBudget(actor, { ...input, amount: "2000.01" });
      expect(saved.amount.toFixed(2)).toBe("2000.01");
      const events = await db.auditEvent.findMany({ where: { actorId: actor.id, action: "Set budget" } });
      expect(events).toHaveLength(2);
      expect(events.map(event => event.changes)).toContainEqual({
        previousAmount: "1234.57", amount: "2000.01", currency: "PHP",
      });
      expect(() => saveBudget({ ...actor, role: "PURCHASER" }, input)).toThrow("Insufficient permission");
    } finally {
      await db.projectBudget.deleteMany({ where: { costCodeId: costCode.id } });
      await db.masterRecord.delete({ where: { id: costCode.id } });
    }
  });

});
