"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth/dal";
import { fieldErrors, vehicleSchema, type FormState } from "@/lib/validation/auth";
import { addVehicle, removeVehicle } from "@/services/vehicles";

export async function addVehicleAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("customer");
  const parsed = vehicleSchema.safeParse({ plateNumber: formData.get("plateNumber") });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  const result = await addVehicle(user, parsed.data.plateNumber);
  if (!result.ok) return { errors: { plateNumber: [result.error] } };

  refresh();
  return { ok: true, message: `Added ${result.data.plateNumber}.` };
}

export async function removeVehicleAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("customer");
  const result = await removeVehicle(user, formData.get("vehicleId"));
  if (!result.ok) return { message: result.error };

  refresh();
  return { ok: true };
}
