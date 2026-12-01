import type { ReservationStatus } from "@/generated/prisma/enums";
import { blockedInterval } from "./window";

export const SLOT_STATUSES = ["available", "reserved", "occupied", "unavailable"] as const;
export type SlotStatus = (typeof SLOT_STATUSES)[number];

export const SLOT_STATUS_LABEL: Record<SlotStatus, string> = {
  available: "Available",
  reserved: "Reserved",
  occupied: "Occupied",
  unavailable: "Unavailable",
};

export type SlotBooking = { id: number; status: ReservationStatus; startAt: Date; endAt: Date; plateNumber: string };
export type SlotReport = { id: number; submittedAt: Date; slotBlockedUntil: Date };

/** Why a slot has its status: the booking or open report behind it, if any. */
export type SlotStatusInfo =
  | { status: "available" | "unavailable" }
  | { status: "occupied"; booking: SlotBooking }
  | { status: "occupied"; report: SlotReport }
  | { status: "reserved"; booking: SlotBooking };

/**
 * A slot's status at `now`, from system records (scope module C):
 * - unavailable: switched off by an admin;
 * - occupied: a checked-in car (overstaying cars included) or an open report of an unknown car;
 * - reserved: a booking holds the slot now, including the gap kept around it;
 * - available: otherwise.
 * Pass only active bookings (booked or checked in) and open reports for this slot.
 */
export function slotStatusAt(
  slot: { isUnavailable: boolean },
  bookings: SlotBooking[],
  openReports: SlotReport[],
  now: Date,
  gapMinutes: number,
): SlotStatusInfo {
  if (slot.isUnavailable) return { status: "unavailable" };
  const t = now.getTime();
  const parked = bookings.find((b) => b.status === "checked_in");
  if (parked) return { status: "occupied", booking: parked };
  const report = openReports.find((r) => r.submittedAt.getTime() <= t && t < r.slotBlockedUntil.getTime());
  if (report) return { status: "occupied", report };
  const holding = bookings
    .filter((b) => b.status === "booked")
    .sort((a, b) => a.startAt.getTime() - b.startAt.getTime())
    .find((b) => {
      const i = blockedInterval(b, gapMinutes, now);
      return i.start <= t && t < i.end;
    });
  if (holding) return { status: "reserved", booking: holding };
  return { status: "available" };
}
