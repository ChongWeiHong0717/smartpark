const HOUR_MS = 60 * 60 * 1000;

/** Number of hours started between two instants (0 when `to` is not after `from`). */
export function startedHours(from: Date, to: Date): number {
  const ms = to.getTime() - from.getTime();
  return ms <= 0 ? 0 : Math.ceil(ms / HOUR_MS);
}

/** Booking fee: every started hour at the hourly rate. */
export function bookingFee(hourlyRateSen: number, startAt: Date, endAt: Date): number {
  return startedHours(startAt, endAt) * hourlyRateSen;
}

/** Overstay fee: every started hour past the end, at `percent` of the hourly rate, rounded up to the sen. */
export function overstayFee(hourlyRateSen: number, percent: number, endAt: Date, leftAt: Date): number {
  return Math.ceil((startedHours(endAt, leftAt) * hourlyRateSen * percent) / 100);
}
