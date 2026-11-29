import type { ReservationStatus } from "@/generated/prisma/enums";

export type { ReservationStatus };

export const RESERVATION_STATUSES = ["booked", "checked_in", "completed", "cancelled", "no_show"] as const satisfies readonly ReservationStatus[];

/** The only allowed reservation status changes. */
export const TRANSITIONS: Record<ReservationStatus, readonly ReservationStatus[]> = {
  booked: ["checked_in", "cancelled", "no_show"],
  checked_in: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
  no_show: [],
};

/** Statuses that hold a slot. */
export const ACTIVE_STATUSES = ["booked", "checked_in"] as const satisfies readonly ReservationStatus[];

export const STATUS_LABEL: Record<ReservationStatus, string> = {
  booked: "Booked",
  checked_in: "Checked in",
  completed: "Completed",
  cancelled: "Cancelled",
  no_show: "No-show",
};

export class InvalidTransitionError extends Error {
  constructor(
    public readonly from: ReservationStatus,
    public readonly to: ReservationStatus,
  ) {
    super(`A ${STATUS_LABEL[from].toLowerCase()} booking cannot become ${STATUS_LABEL[to].toLowerCase()}.`);
    this.name = "InvalidTransitionError";
  }
}

export function canTransition(from: ReservationStatus, to: ReservationStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function assertTransition(from: ReservationStatus, to: ReservationStatus): void {
  if (!canTransition(from, to)) throw new InvalidTransitionError(from, to);
}
