"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth/dal";
import { formatRM } from "@/lib/money";
import type { FormState } from "@/lib/validation/auth";
import { MAX_PHOTO_BYTES, MAX_PHOTOS } from "@/lib/violations/photos";
import { payPenaltyOnline } from "@/services/penalties";
import { cancelReservation, checkIn, checkOut, settleOutstanding } from "@/services/reservations";
import { describeSubmitResult, submitReport } from "@/services/violations";

export async function reportSlotAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("customer");
  const files = formData.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
  // Refuse oversized uploads before reading them into memory; the service checks again.
  if (files.length > MAX_PHOTOS) return { errors: { photos: [`Add at most ${MAX_PHOTOS} photos.`] } };
  if (files.some((f) => f.size > MAX_PHOTO_BYTES)) {
    return { errors: { photos: [`Each photo must be ${MAX_PHOTO_BYTES / 1024 / 1024} MB or smaller.`] } };
  }
  const photos = await Promise.all(files.map(async (f) => ({ bytes: new Uint8Array(await f.arrayBuffer()) })));
  const result = await submitReport(
    user,
    { reservationId: formData.get("reservationId"), description: formData.get("description") ?? "" },
    photos,
  );
  if (!result.ok) return result.field ? { errors: { [result.field]: [result.error] } } : { message: result.error };
  refresh();
  return { ok: true, message: describeSubmitResult(result.data) };
}

export async function payPenaltyAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("customer");
  const result = await payPenaltyOnline(user, formData.get("penaltyId"));
  if (!result.ok) return { message: result.error };
  refresh();
  return { ok: true, message: "Fine paid by card (simulated). You are no longer blocked by it." };
}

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
