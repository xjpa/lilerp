import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { getDb } from "../src/lib/db";
import { roleLabels } from "../src/features/auth/permissions";
import type { Role } from "@prisma/client";

const accounts = {
  admin: "ADMIN",
  projects: "PROJECT_MANAGER",
  purchasing: "PURCHASER",
  warehouse: "WAREHOUSE_CLERK",
  accounting: "ACCOUNTANT",
} satisfies Record<string, Role>;

export async function seedAccounts() {
  const db = getDb();
  for (const [handle, role] of Object.entries(accounts)) {
    const email = `${handle}@narra.example`;
    if (await db.user.findUnique({ where: { email } })) continue;
    const id = randomUUID();
    const password = await hashPassword(process.env.LILERP_DEMO_PASSWORD ?? "Narra-demo-2026!");
    await db.user.create({
      data: {
        id, email, name: roleLabels[role], role, emailVerified: true,
        accounts: { create: { id: randomUUID(), accountId: id, providerId: "credential", password } },
      },
    });
  }
}
