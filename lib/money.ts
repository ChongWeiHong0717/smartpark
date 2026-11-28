/** Formats sen as Malaysian ringgit, e.g. 350 -> "RM 3.50". */
export function formatRM(sen: number): string {
  return `RM ${(sen / 100).toFixed(2)}`;
}

/** Parses a ringgit amount such as "3", "3.5" or "3.50" into sen. Returns null when invalid. */
export function parseRMToSen(input: string): number | null {
  const match = /^\s*(\d{1,6})(?:\.(\d{1,2}))?\s*$/.exec(input);
  if (!match) return null;
  const ringgit = Number(match[1]);
  const cents = Number((match[2] ?? "").padEnd(2, "0"));
  return ringgit * 100 + cents;
}
