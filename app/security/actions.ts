"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth/dal";
import { formatRM } from "@/lib/money";
import type { FormState } from "@/lib/validation/auth";
import { confirmVehicleLeft, settleOutstanding } from "@/services/reservations";

export async function confirmLeftAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("security", "admin");
  const result = await confirmVehicleLeft(user, formData.get("reservationId"));
  if (!result.ok) return { message: result.error };
  refresh();
  const { overstayFeeSen, outstandingSen } = result.data;
  return {
    ok: true,
    message:
      outstandingSen > 0
        ? `Closed. Overstay ${formatRM(overstayFeeSen)}, ${formatRM(outstandingSen)} still unpaid.`
        : `Closed. Overstay ${formatRM(overstayFeeSen)} taken from credits.`,
  };
}

export async function paidAtOfficeAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("security", "admin");
  const result = await settleOutstanding(user, formData.get("reservationId"), "office");
  if (!result.ok) return { message: result.error };
  refresh();
  return { ok: true, message: "Payment recorded." };
}
