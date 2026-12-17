import type { Role } from "@prisma/client";

export const roleLabels: Record<Role, string> = {
  ADMIN: "Administrator",
  PROJECT_MANAGER: "Project manager",
  PURCHASER: "Purchaser",
  WAREHOUSE_CLERK: "Warehouse clerk",
  ACCOUNTANT: "Accountant",
};

const grants = {
  createProject: ["PROJECT_MANAGER"],
  manageCustomers: ["PROJECT_MANAGER"],
  manageSites: ["PROJECT_MANAGER"],
  manageSuppliers: ["PURCHASER"],
  manageMaterials: ["WAREHOUSE_CLERK"],
  manageCostCodes: ["ACCOUNTANT"],
  manageBudgets: ["PROJECT_MANAGER", "ACCOUNTANT"],
  reviewPurchases: ["PROJECT_MANAGER"],
  manageOrders: ["PURCHASER"],
  manageRequests: ["PROJECT_MANAGER"],
  viewHistory: ["PROJECT_MANAGER", "ACCOUNTANT"],
} satisfies Record<string, Role[]>;

export function can(role: Role, permission: keyof typeof grants) {
  const allowed: readonly Role[] = grants[permission];
  return role === "ADMIN" || allowed.includes(role);
}

export type Actor = { id: string; role: Role };

export function assertPermission(actor: Actor, permission: keyof typeof grants) {
  if (!can(actor.role, permission)) throw new Error("Insufficient permission.");
}
