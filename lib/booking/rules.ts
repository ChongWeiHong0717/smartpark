const MINUTE_MS = 60_000;

/** Cancellation is allowed up to `cutoffMinutes` before the start, inclusive. */
export function canCancel(startAt: Date, now: Date, cutoffMinutes: number): boolean {
  return now.getTime() <= startAt.getTime() - cutoffMinutes * MINUTE_MS;
}

export type CheckInWindow = "early" | "open" | "late";

/** Check-in is open from `early` minutes before the start until `grace` minutes after it, both inclusive. */
export function checkInWindow(startAt: Date, now: Date, earlyMinutes: number, graceMinutes: number): CheckInWindow {
  const t = now.getTime();
  if (t < startAt.getTime() - earlyMinutes * MINUTE_MS) return "early";
  if (t > startAt.getTime() + graceMinutes * MINUTE_MS) return "late";
  return "open";
}
