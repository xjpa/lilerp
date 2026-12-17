import { z } from "zod";

export const purchasingStatusLabels = {
  DRAFT: "Draft", SUBMITTED: "Awaiting approval", APPROVED: "Approved", REJECTED: "Rejected",
} as const;

const id = z.string().trim().min(1).max(100);
const quantity = z.string().trim().regex(/^\d{1,9}(?:\.\d{1,3})?$/, "Enter a quantity with up to three decimal places.")
  .refine(value => /[1-9]/.test(value), "Quantity must be greater than zero.");

export const requestInput = z.object({
  projectId: id,
  note: z.string().trim().max(1000),
  lines: z.array(z.object({ materialId: id, costCodeId: id, quantity })).min(1).max(50),
}).refine(({ lines }) => new Set(lines.map(line => JSON.stringify([line.materialId, line.costCodeId]))).size === lines.length, {
  message: "Combine duplicate materials on the same cost code into one line.",
});

export type PurchaseFormResult = { error?: string };

const unitPrice = z.string().trim().regex(/^\d{1,6}(?:\.\d{1,2})?$/, "Use a PHP unit price with up to two decimal places.")
  .refine(value => /[1-9]/.test(value), "Unit price must be greater than zero.");

export const orderInput = z.object({
  supplierId: id,
  lines: z.array(z.object({ requestLineId: id, quantity, unitPrice })).min(1, "Enter a quantity and price for at least one line.").max(50),
}).refine(({ lines }) => new Set(lines.map(line => line.requestLineId)).size === lines.length, {
  message: "Enter each request line only once.",
});

export const reviewInput = z.object({
  decision: z.enum(["approve", "reject"]),
  reason: z.string().trim().max(500),
}).refine(({ decision, reason }) => decision === "approve" || reason.length > 0, {
  message: "Enter a reason for rejecting this document.",
});
