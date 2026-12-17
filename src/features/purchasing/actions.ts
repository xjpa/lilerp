"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ZodError } from "zod";
import { requirePermission } from "../auth/session";
import { UnavailableRecord } from "../records/service";
import { changeRequest, PurchasingError, reviewRequest, saveRequest } from "./requests";
import { changeOrder, reviewOrder, saveOrder } from "./orders";
import type { PurchaseFormResult } from "./schema";

function read(form: FormData, name: string) {
  return String(form.get(name) ?? "");
}

function businessError(error: unknown): PurchaseFormResult {
  if (error instanceof ZodError) return { error: error.issues[0]?.message ?? "Check the form fields." };
  if (error instanceof PurchasingError || error instanceof UnavailableRecord) return { error: error.message };
  throw error;
}

export async function saveMaterialRequest(id: string | null, _state: PurchaseFormResult, form: FormData) {
  const actor = await requirePermission("manageRequests");
  let request;
  try {
    request = await saveRequest(actor, id, {
      projectId: read(form, "projectId"), note: read(form, "note"),
      lines: form.getAll("materialId").map((materialId, i) => ({
        materialId, costCodeId: form.getAll("costCodeId")[i], quantity: form.getAll("quantity")[i],
      })),
    });
  } catch (error) {
    return businessError(error);
  }
  revalidatePath("/purchasing");
  redirect(`/purchasing/requests/${request.id}`);
}

export async function transitionMaterialRequest(id: string, _state: PurchaseFormResult, form: FormData) {
  const actor = await requirePermission("manageRequests");
  const operation = read(form, "operation");
  if (operation !== "submit" && operation !== "withdraw") return { error: "Choose an available action." };
  try {
    await changeRequest(actor, id, operation);
  } catch (error) {
    return businessError(error);
  }
  revalidatePath("/purchasing");
  revalidatePath(`/purchasing/requests/${id}`);
  return {};
}


export async function savePurchaseOrder(requestId: string, id: string | null, _state: PurchaseFormResult, form: FormData) {
  const actor = await requirePermission("manageOrders");
  const quantities = form.getAll("quantity");
  const prices = form.getAll("unitPrice");
  let order;
  try {
    order = await saveOrder(actor, requestId, id, {
      supplierId: read(form, "supplierId"),
      lines: form.getAll("requestLineId").map((requestLineId, i) => ({
        requestLineId, quantity: quantities[i], unitPrice: prices[i],
      })).filter(line => String(line.quantity ?? "").trim() || String(line.unitPrice ?? "").trim()),
    });
  } catch (error) {
    return businessError(error);
  }
  revalidatePath("/purchasing");
  revalidatePath(`/purchasing/requests/${requestId}`);
  redirect(`/purchasing/orders/${order.id}`);
}

export async function reviewMaterialRequest(id: string, _state: PurchaseFormResult, form: FormData) {
  const actor = await requirePermission("reviewPurchases");
  try {
    await reviewRequest(actor, id, { decision: read(form, "operation"), reason: read(form, "reason") });
  } catch (error) {
    return businessError(error);
  }
  revalidatePath("/purchasing");
  revalidatePath(`/purchasing/requests/${id}`);
  return {};
}

export async function transitionPurchaseOrder(id: string, _state: PurchaseFormResult, form: FormData) {
  const operation = read(form, "operation");
  const review = operation === "approve" || operation === "reject";
  const actor = await requirePermission(review ? "reviewPurchases" : "manageOrders");
  try {
    if (review) {
      await reviewOrder(actor, id, { decision: operation, reason: read(form, "reason") });
    } else if (operation === "submit" || operation === "withdraw") {
      await changeOrder(actor, id, operation);
    } else {
      return { error: "Choose an available action." };
    }
  } catch (error) {
    return businessError(error);
  }
  revalidatePath("/purchasing");
  revalidatePath("/projects/[id]", "page");
  revalidatePath(`/purchasing/orders/${id}`);
  return {};
}
