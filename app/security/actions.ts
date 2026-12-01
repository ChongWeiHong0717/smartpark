"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth/dal";
import { formatRM } from "@/lib/money";
import type { FormState } from "@/lib/validation/auth";
import { PENALTY_REASON_LABEL } from "@/lib/violations/status";
import { recordPenaltyPaidAtOffice } from "@/services/penalties";
import { confirmVehicleLeft, settleOutstanding } from "@/services/reservations";
import { decideReport, startReview } from "@/services/violations";

export async function startReviewAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("security", "admin");
  const result = await startReview(user, formData.get("reportId"));
  if (!result.ok) return { message: result.error };
  refresh();
  return { ok: true, message: "You are now reviewing this report." };
}

export async function decideReportAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("security", "admin");
  const result = await decideReport(user, {
    reportId: formData.get("reportId"),
    decision: formData.get("decision"),
    offenderPlate: formData.get("offenderPlate") ?? "",
    vehicleOnSite: formData.get("vehicleOnSite") === "on",
    photosClear: formData.get("photosClear") === "on",
    reason: formData.get("reason") ?? "",
    notes: formData.get("notes") ?? "",
  });
  if (!result.ok) return result.field ? { errors: { [result.field]: [result.error] } } : { message: result.error };
  refresh();
  const { status, penalty, compensationPendingSen } = result.data;
  if (status === "rejected") return { ok: true, message: "Report rejected." };
  const parts = ["Report approved."];
  if (penalty) {
    parts.push(
      `${PENALTY_REASON_LABEL[penalty.reason]} fine of ${formatRM(penalty.amountSen)} recorded${penalty.registered ? "; the customer is blocked until it is paid" : " against an unregistered plate"}.`,
    );
  }
  if (compensationPendingSen > 0) {
    parts.push(`${formatRM(compensationPendingSen)} compensation for the reporter is waiting for an administrator's approval.`);
  }
  return { ok: true, message: parts.join(" ") };
}

export async function penaltyPaidAtOfficeAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("security", "admin");
  const result = await recordPenaltyPaidAtOffice(user, formData.get("penaltyId"));
  if (!result.ok) return { message: result.error };
  refresh();
  return { ok: true, message: "Fine payment recorded." };
}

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
