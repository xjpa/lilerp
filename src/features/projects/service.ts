import { getDb } from "../../lib/db";
import { assertPermission, type Actor } from "../auth/permissions";
import { nextDocumentNumber, recordAudit } from "../history/service";
import { requireActiveRecord } from "../records/service";
import { projectSchema } from "./schema";

export function listProjects() {
  return getDb().project.findMany({
    include: { customer: true, site: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
}

export function findProject(id: string) {
  return getDb().project.findUnique({
    where: { id },
    include: {
      customer: true,
      site: true,
      budgets: { include: { costCode: true }, orderBy: { costCode: { code: "asc" } } },
    },
  });
}

export function createProject(actor: Actor, input: unknown) {
  assertPermission(actor, "createProject");
  const data = projectSchema.parse(input);
  return getDb().$transaction(async (tx) => {
    await requireActiveRecord(tx, data.customerId, "CUSTOMER");
    await requireActiveRecord(tx, data.siteId, "SITE");
    const documentNumber = await nextDocumentNumber(tx, "PRJ");
    const project = await tx.project.create({ data: { ...data, documentNumber } });
    await recordAudit(tx, {
      actorId: actor.id, action: "Created", entityType: "Project",
      entityId: project.id, label: `${documentNumber} · ${project.name}`, projectId: project.id,
      changes: { code: project.code, status: project.status, customerId: data.customerId, siteId: data.siteId },
    });
    return project;
  });
}
