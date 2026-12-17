"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "../auth/session";
import { budgetSchema, recordKind, recordSchema, recordTypes } from "./schema";
import { archiveRecord, createRecord, saveBudget, UnavailableRecord } from "./service";

export type FormResult = { message?: string; ok?: boolean };

export async function addRecord(form: FormData) {
  const kind = recordKind.parse(form.get("kind"));
  const actor = await requirePermission(recordTypes[kind].permission);
  const parsed = recordSchema.safeParse({
    kind, code: form.get("code"), name: form.get("name"),
    address: form.get("address") ?? "", unit: form.get("unit") ?? "",
  });
  const path = `/records?kind=${kind}`;
  if (!parsed.success) redirect(`${path}&error=invalid`);
  try {
    await createRecord(actor, parsed.data);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      redirect(`${path}&error=duplicate`);
    }
    throw error;
  }
  revalidatePath("/records");
  redirect(path);
}

export async function archiveMasterRecord(form: FormData) {
  const kind = recordKind.parse(form.get("kind"));
  const actor = await requirePermission(recordTypes[kind].permission);
  await archiveRecord(actor, String(form.get("id") ?? ""), kind);
  revalidatePath("/records");
  revalidatePath("/projects/new");
}

export async function updateBudget(projectId: string, _previous: FormResult, form: FormData): Promise<FormResult> {
  const actor = await requirePermission("manageBudgets");
  const parsed = budgetSchema.safeParse({ projectId, costCodeId: form.get("costCodeId"), amount: form.get("amount") });
  if (!parsed.success) return { message: "Choose a cost code and enter a valid PHP amount with up to two decimal places." };
  try {
    await saveBudget(actor, parsed.data);
  } catch (error) {
    if (error instanceof UnavailableRecord) return { message: error.message };
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      return { message: "This project is no longer available." };
    }
    throw error;
  }
  revalidatePath(`/projects/${projectId}`);
  return { ok: true, message: "Budget saved." };
}
