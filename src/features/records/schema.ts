import { z } from "zod";

export const recordKinds = ["CUSTOMER", "SUPPLIER", "MATERIAL", "SITE", "COST_CODE"] as const;

export const recordTypes = {
  CUSTOMER: { title: "Customers", permission: "manageCustomers" },
  SUPPLIER: { title: "Suppliers", permission: "manageSuppliers" },
  MATERIAL: { title: "Materials", permission: "manageMaterials" },
  SITE: { title: "Sites", permission: "manageSites" },
  COST_CODE: { title: "Cost codes", permission: "manageCostCodes" },
} as const;

export const recordKind = z.enum(recordKinds);
export const readableCode = z.string().trim().toUpperCase().min(2).max(24)
  .regex(/^[A-Z0-9]+(?:-[A-Z0-9]+)*$/, "Use letters, numbers, and hyphens between words.");

export const recordSchema = z.object({
  kind: recordKind,
  code: readableCode,
  name: z.string().trim().min(1).max(120),
  address: z.string().trim().max(240),
  unit: z.string().trim().max(24),
}).superRefine((record, ctx) => {
  if (record.kind === "SITE" && !record.address) {
    ctx.addIssue({ code: "custom", path: ["address"], message: "Enter the site address." });
  }
  if (record.kind === "MATERIAL" && !record.unit) {
    ctx.addIssue({ code: "custom", path: ["unit"], message: "Enter the base unit." });
  }
});

export const budgetSchema = z.object({
  projectId: z.string().min(1),
  costCodeId: z.string().min(1),
  amount: z.string().trim().regex(/^\d{1,12}(?:\.\d{1,2})?$/, "Enter a nonnegative PHP amount with up to two decimal places."),
});
