/** Uppercases a plate and strips spaces and hyphens, e.g. "wxy 1234" -> "WXY1234". */
export function normalizePlate(input: string): string {
  return input.toUpperCase().replace(/[\s-]+/g, "");
}

/** Validates a normalized plate: 2-10 letters/digits with at least one of each. */
export function isValidPlate(plate: string): boolean {
  return /^[A-Z0-9]{2,10}$/.test(plate) && /[A-Z]/.test(plate) && /[0-9]/.test(plate);
}
