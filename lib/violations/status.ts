import type { PenaltyReason, ViolationStatus } from "@/generated/prisma/enums";

export const PENALTY_REASON_LABEL: Record<PenaltyReason, string> = {
  overstay: "Overstay",
  wrong_slot: "Parked in another customer's slot",
};

export type { ViolationStatus };

export const VIOLATION_STATUSES = ["submitted", "under_review", "approved", "rejected"] as const satisfies readonly ViolationStatus[];

/** Reports security still has to decide. While open, the reported slot counts as occupied. */
export const OPEN_REPORT_STATUSES = ["submitted", "under_review"] as const satisfies readonly ViolationStatus[];

/** The only allowed report status changes. Security may decide straight from Submitted. */
export const REPORT_TRANSITIONS: Record<ViolationStatus, readonly ViolationStatus[]> = {
  submitted: ["under_review", "approved", "rejected"],
  under_review: ["approved", "rejected"],
  approved: [],
  rejected: [],
};

export const REPORT_STATUS_LABEL: Record<ViolationStatus, string> = {
  submitted: "Submitted",
  under_review: "Under review",
  approved: "Approved",
  rejected: "Rejected",
};

export class InvalidReportTransitionError extends Error {
  constructor(
    public readonly from: ViolationStatus,
    public readonly to: ViolationStatus,
  ) {
    super(`A ${REPORT_STATUS_LABEL[from].toLowerCase()} report cannot become ${REPORT_STATUS_LABEL[to].toLowerCase()}.`);
    this.name = "InvalidReportTransitionError";
  }
}

export function canReportTransition(from: ViolationStatus, to: ViolationStatus): boolean {
  return REPORT_TRANSITIONS[from].includes(to);
}

export function assertReportTransition(from: ViolationStatus, to: ViolationStatus): void {
  if (!canReportTransition(from, to)) throw new InvalidReportTransitionError(from, to);
}

/**
 * Scope rule: if the vehicle had left before security arrived, a report may only be
 * approved when the photos clearly show the plate and the slot number.
 */
export function canApprove(vehicleOnSite: boolean, photosClear: boolean): boolean {
  return vehicleOnSite || photosClear;
}
