// Configurable business settings. Defaults live here; an admin-saved row in `Setting` overrides one.

export type SettingUnit = "minutes" | "hours" | "days" | "months" | "percent" | "sen";

export type SettingDef = { label: string; help: string; unit: SettingUnit; min: number; max: number; default: number };

export const SETTING_DEFS = {
  bookingStepMinutes: {
    label: "Booking step",
    help: "Start times and durations move in steps of this size.",
    unit: "minutes",
    min: 5,
    max: 60,
    default: 15,
  },
  maxBookingHours: {
    label: "Longest booking",
    help: "The most a single booking can last.",
    unit: "hours",
    min: 1,
    max: 24,
    default: 12,
  },
  maxAdvanceDays: {
    label: "Book ahead",
    help: "How far ahead a booking can start.",
    unit: "days",
    min: 1,
    max: 90,
    default: 14,
  },
  gapMinutes: {
    label: "Gap between bookings",
    help: "Kept free on the same slot before and after every booking.",
    unit: "minutes",
    min: 0,
    max: 120,
    default: 15,
  },
  earlyCheckInMinutes: {
    label: "Early check-in",
    help: "How early before the start a customer may check in.",
    unit: "minutes",
    min: 0,
    max: 120,
    default: 15,
  },
  gracePeriodMinutes: {
    label: "Grace period",
    help: "How late after the start a customer may still check in.",
    unit: "minutes",
    min: 0,
    max: 120,
    default: 15,
  },
  cancelCutoffMinutes: {
    label: "Cancellation cut-off",
    help: "Cancelling, with a full refund to credits, is allowed until this long before the start.",
    unit: "minutes",
    min: 0,
    max: 1440,
    default: 60,
  },
  overstayRatePercent: {
    label: "Overstay rate",
    help: "Overstay is charged per started hour at this percentage of the hourly rate.",
    unit: "percent",
    min: 100,
    max: 1000,
    default: 200,
  },
  topUpMinSen: {
    label: "Smallest top-up",
    help: "Minimum credit top-up.",
    unit: "sen",
    min: 100,
    max: 100_000,
    default: 1000,
  },
  topUpMaxSen: {
    label: "Largest top-up",
    help: "Maximum credit top-up.",
    unit: "sen",
    min: 100,
    max: 1_000_000,
    default: 50_000,
  },
  overstayPenaltySen: {
    label: "Overstay penalty",
    help: "Flat fine when a car is still parked after its end time, on top of the overstay charge. Unpaid, it blocks check-out and new bookings. 0 turns it off.",
    unit: "sen",
    min: 0,
    max: 100_000,
    default: 5000,
  },
  wrongSlotPenaltySen: {
    label: "Wrong-slot penalty",
    help: "Fine recorded against the plate of a car found in someone else's slot (approved report). 0 turns it off.",
    unit: "sen",
    min: 0,
    max: 100_000,
    default: 5000,
  },
  compensationHours: {
    label: "Report compensation",
    help: "When a violation report is approved, the reporter gets this many hours at their booking's hourly rate as credit. 0 turns it off.",
    unit: "hours",
    min: 0,
    max: 24,
    default: 2,
  },
  compensationExpiryMonths: {
    label: "Compensation expiry",
    help: "Compensation credit not spent within this time expires.",
    unit: "months",
    min: 1,
    max: 60,
    default: 12,
  },
} as const satisfies Record<string, SettingDef>;

export type SettingKey = keyof typeof SETTING_DEFS;
export type Settings = Record<SettingKey, number>;

export const SETTING_KEYS = Object.keys(SETTING_DEFS) as SettingKey[];

export const DEFAULT_SETTINGS: Settings = Object.fromEntries(
  SETTING_KEYS.map((k) => [k, SETTING_DEFS[k].default]),
) as Settings;

export function isSettingKey(key: string): key is SettingKey {
  return Object.hasOwn(SETTING_DEFS, key);
}

/** Merges stored rows over the defaults, ignoring unknown keys and out-of-range values. */
export function mergeSettings(rows: { key: string; value: number }[]): Settings {
  const merged = { ...DEFAULT_SETTINGS };
  for (const { key, value } of rows) {
    if (!isSettingKey(key)) continue;
    const def = SETTING_DEFS[key];
    if (Number.isInteger(value) && value >= def.min && value <= def.max) merged[key] = value;
  }
  return merged;
}

/** Cross-field rules: returns an error message, or null when the settings are consistent. */
export function checkSettingsConsistency(s: Settings): string | null {
  if (s.topUpMinSen > s.topUpMaxSen) return "The smallest top-up cannot be larger than the largest top-up.";
  if ((s.maxBookingHours * 60) % s.bookingStepMinutes !== 0) {
    return "The longest booking must be a whole number of booking steps.";
  }
  if (60 % s.bookingStepMinutes !== 0) return "The booking step must divide an hour evenly (5, 10, 15, 20, 30 or 60).";
  return null;
}
