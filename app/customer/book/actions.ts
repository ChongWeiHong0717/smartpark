"use server";

import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/dal";
import type { FormState } from "@/lib/validation/auth";
import { createReservation, quoteReservation } from "@/services/reservations";

export type BookingInput = { carparkId: string; vehicleId: string; date: string; time: string; durationMinutes: string };

export type QuoteView =
  | { ok: true; feeSen: number; balanceSen: number; enoughCredit: boolean; slotAvailable: boolean }
  | { ok: false; error: string; field?: string };

/** Live price preview for the booking form. */
export async function quoteAction(input: BookingInput): Promise<QuoteView> {
  const user = await requireRole("customer");
  const result = await quoteReservation(user, input);
  if (!result.ok) return { ok: false, error: result.error, field: result.field };
  const { feeSen, balanceSen, enoughCredit, slotAvailable } = result.data;
  return { ok: true, feeSen, balanceSen, enoughCredit, slotAvailable };
}

export async function bookAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("customer");
  const result = await createReservation(user, {
    carparkId: formData.get("carparkId"),
    vehicleId: formData.get("vehicleId"),
    date: formData.get("date"),
    time: formData.get("time"),
    durationMinutes: formData.get("durationMinutes"),
  });
  if (!result.ok) {
    return result.field ? { errors: { [result.field]: [result.error] } } : { message: result.error };
  }
  redirect(`/customer/reservations/${result.data.id}?booked=1`);
}
