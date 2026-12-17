import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "../../lib/db";
import { getAuth } from "./auth";
import { can } from "./permissions";

export const currentUser = cache(async () => {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) return null;
  return getDb().user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, role: true },
  });
});

export async function requireUser() {
  const user = await currentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requirePermission(permission: Parameters<typeof can>[1]) {
  const user = await requireUser();
  if (!can(user.role, permission)) redirect("/forbidden");
  return user;
}
