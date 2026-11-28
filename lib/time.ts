export const DISPLAY_TIME_ZONE = "Asia/Kuala_Lumpur";

const formatter = new Intl.DateTimeFormat("en-MY", {
  timeZone: DISPLAY_TIME_ZONE,
  dateStyle: "medium",
  timeStyle: "short",
});

/** Formats a UTC instant for display in Malaysia time. */
export function formatKL(date: Date): string {
  return formatter.format(date);
}
