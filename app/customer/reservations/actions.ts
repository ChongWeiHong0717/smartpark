"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth/dal";
import { formatRM } from "@/lib/money";
import type { FormState } from "@/lib/validation/auth";
import { cancelReservation, checkIn, checkOut, settleOutstanding } from "@/services/reservations";

export async function cancelAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("customer");
  const result = await cancelReservation(user, formData.get("reservationId"));
  if (!result.ok) return { message: result.error };
  refresh();
  return { ok: true, message: "Booking cancelled. The fee was refunded to your credits." };
}

export async function checkInAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("customer");
  const result = await checkIn(user, formData.get("reservationId"));
  if (!result.ok) return { message: result.error };
  refresh();
  return { ok: true, message: "Checked in. Follow the route to your slot." };
}

export async function checkOutAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("customer");
  const result = await checkOut(user, formData.get("reservationId"));
  if (!result.ok) return { message: result.error };
  refresh();
  const { overstayFeeSen, fromCreditsSen, outstandingSen } = result.data;
  if (overstayFeeSen === 0) return { ok: true, message: "Checked out. Thanks for parking with us." };
  if (outstandingSen === 0) {
    return { ok: true, message: `Checked out. Overstay of ${formatRM(overstayFeeSen)} was taken from your credits.` };
  }
  return {
    ok: true,
    message: `Checked out. Overstay is ${formatRM(overstayFeeSen)}: ${formatRM(fromCreditsSen)} from credits, ${formatRM(outstandingSen)} still to pay at the exit gate or the security office.`,
  };
}

export async function payAtGateAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("customer");
  const result = await settleOutstanding(user, formData.get("reservationId"), "gate_card");
  if (!result.ok) return { message: result.error };
  refresh();
  return { ok: true, message: "Paid by card at the exit gate (simulated)." };
}
