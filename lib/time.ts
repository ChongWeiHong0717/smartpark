export const DISPLAY_TIME_ZONE = "Asia/Kuala_Lumpur";
/** Malaysia has no daylight saving: always UTC+8. */
const KL_OFFSET_MS = 8 * 60 * 60 * 1000;

const formatter = new Intl.DateTimeFormat("en-MY", {
  timeZone: DISPLAY_TIME_ZONE,
  dateStyle: "medium",
  timeStyle: "short",
});

const timeFormatter = new Intl.DateTimeFormat("en-MY", {
  timeZone: DISPLAY_TIME_ZONE,
  timeStyle: "short",
});

/** Formats a UTC instant for display in Malaysia time. */
export function formatKL(date: Date): string {
  return formatter.format(date);
}

/** Formats only the time of day in Malaysia time. */
export function formatKLTime(date: Date): string {
  return timeFormatter.format(date);
}

/** Parses a Malaysia-time date ("YYYY-MM-DD") and time ("HH:MM") into a UTC instant, or null when invalid. */
export function parseKLDateTime(date: string, time: string): Date | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{2}):(\d{2})$/.exec(time);
  if (!d || !t) return null;
  const year = Number(d[1]);
  const month = Number(d[2]);
  const day = Number(d[3]);
  const hour = Number(t[1]);
  const minute = Number(t[2]);
  if (hour > 23 || minute > 59) return null;
  const local = Date.UTC(year, month - 1, day, hour, minute);
  const check = new Date(local);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
  return new Date(local - KL_OFFSET_MS);
}

/** The Malaysia-time calendar date of an instant, as "YYYY-MM-DD". */
export function klDateString(date: Date): string {
  return new Date(date.getTime() + KL_OFFSET_MS).toISOString().slice(0, 10);
}

/** The Malaysia-time clock time of an instant, as "HH:MM". */
export function klTimeString(date: Date): string {
  return new Date(date.getTime() + KL_OFFSET_MS).toISOString().slice(11, 16);
}

/** "1 h 20 min" style duration. */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h ? `${h} h` : "", m ? `${m} min` : ""].filter(Boolean).join(" ") || "0 min";
}
