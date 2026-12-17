import { getDb } from "../../lib/db";
import { requireActiveRecord } from "../records/service";
import { projectSchema } from "./schema";

export function listProjects() {
  return getDb().project.findMany({ include: { customer: true, site: true }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
}
export function findProject(id: string) {
  return getDb().project.findUnique({ where: { id }, include: { customer: true, site: true, budgets: { include: { costCode: true }, orderBy: { costCode: { code: "asc" } } } } });
}
export function createProject(input: unknown) {
  const data = projectSchema.parse(input);
  return getDb().$transaction(async (tx) => {
    await requireActiveRecord(tx, data.customerId, "CUSTOMER");
    await requireActiveRecord(tx, data.siteId, "SITE");
    return tx.project.create({ data });
  });
}
