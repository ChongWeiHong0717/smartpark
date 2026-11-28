"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth/dal";
import type { FormState } from "@/lib/validation/auth";
import { createCarpark, deleteCarpark, updateCarpark } from "@/services/carparks";

function toFormState(result: { ok: false; error: string; field?: string }): FormState {
  return result.field ? { errors: { [result.field]: [result.error] } } : { message: result.error };
}

export async function createCarparkAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole("admin");
  const result = await createCarpark(admin, { name: formData.get("name"), hourlyRate: formData.get("hourlyRate") });
  if (!result.ok) return toFormState(result);
  refresh();
  return { ok: true, message: `Added ${result.data.name}. Open “Edit layout” to place its slots.` };
}

export async function updateCarparkAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole("admin");
  const result = await updateCarpark(admin, formData.get("carparkId"), {
    name: formData.get("name"),
    hourlyRate: formData.get("hourlyRate"),
  });
  if (!result.ok) return toFormState(result);
  refresh();
  return { ok: true, message: "Details saved." };
}

export async function deleteCarparkAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole("admin");
  const result = await deleteCarpark(admin, formData.get("carparkId"));
  if (!result.ok) return { message: result.error };
  refresh();
  return { ok: true };
}
