/** Uppercases a plate and strips spaces and hyphens, e.g. "wxy 1234" -> "WXY1234". */
export function normalizePlate(input: string): string {
  return input.toUpperCase().replace(/[\s-]+/g, "");
}

/**
 * Validates a normalized plate: 1-10 letters/digits with at least one digit.
 * Number-only plates such as "1" or "11" are valid special Malaysian plates.
 */
export function isValidPlate(plate: string): boolean {
  return /^[A-Z0-9]{1,10}$/.test(plate) && /[0-9]/.test(plate);
}
