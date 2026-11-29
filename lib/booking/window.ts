import type { Settings } from "@/lib/settings";
import type { ReservationStatus } from "./status";

const MINUTE_MS = 60_000;

export type WindowCheck = { ok: true } | { ok: false; error: string; field: "date" | "time" | "duration" };

/** Checks a requested booking window against the settings. Times are UTC instants. */
export function checkWindow(
  startAt: Date,
  durationMinutes: number,
  now: Date,
  s: Pick<Settings, "bookingStepMinutes" | "maxBookingHours" | "maxAdvanceDays">,
): WindowCheck {
  const step = s.bookingStepMinutes;
  if (startAt.getTime() % (step * MINUTE_MS) !== 0) {
    return { ok: false, error: `Start time must be on a ${step}-minute step.`, field: "time" };
  }
  if (!Number.isInteger(durationMinutes) || durationMinutes < step || durationMinutes % step !== 0) {
    return { ok: false, error: `Duration must be a multiple of ${step} minutes.`, field: "duration" };
  }
  if (durationMinutes > s.maxBookingHours * 60) {
    return { ok: false, error: `A booking can last at most ${s.maxBookingHours} hours.`, field: "duration" };
  }
  if (startAt.getTime() <= now.getTime()) {
    return { ok: false, error: "Start time must be in the future.", field: "time" };
  }
  if (startAt.getTime() > now.getTime() + s.maxAdvanceDays * 24 * 60 * MINUTE_MS) {
    return { ok: false, error: `You can book at most ${s.maxAdvanceDays} days ahead.`, field: "date" };
  }
  return { ok: true };
}

export type Interval = { start: number; end: number };

/**
 * The time a reservation keeps its slot from others: [start − gap, end + gap).
 * A checked-in booking past its end is still parked, so it blocks until now + gap.
 */
export function blockedInterval(
  res: { startAt: Date; endAt: Date; status: ReservationStatus },
  gapMinutes: number,
  now: Date,
): Interval {
  const gap = gapMinutes * MINUTE_MS;
  const end = res.status === "checked_in" ? Math.max(res.endAt.getTime(), now.getTime()) : res.endAt.getTime();
  return { start: res.startAt.getTime() - gap, end: end + gap };
}

/** Half-open interval overlap. */
export function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end;
}
