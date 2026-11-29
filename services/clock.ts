import "server-only";
import * as z from "zod";
import { db } from "@/lib/db";
import { fail, ok, type ServiceResult } from "@/lib/result";
import { assertRole, ROLES, type Actor } from "@/lib/roles";
import { parseKLDateTime } from "@/lib/time";

/**
 * Simulated clock, a testing aid. When SIMULATED_CLOCK=on (and never in production) the app's
 * business time is real time plus a stored offset, so check-in windows, no-shows and overstays
 * can be tried without waiting. The offset keeps ticking with real time.
 *
 * Business time (bookings, check-in/out, overstay, timed rules) must come from `appNow()`.
 * Sessions and audit timestamps (`createdAt`) stay on real time.
 */

const CLOCK_ID = 1;
/** The clock can be moved at most a year either way. */
const MAX_OFFSET_SECONDS = 366 * 24 * 60 * 60;

export const CLOCK_DISABLED = "The simulated clock is turned off.";
export const CLOCK_OUT_OF_RANGE = "The simulated clock can be moved at most a year from real time.";

export function clockEnabled(): boolean {
  return process.env.NODE_ENV !== "production" && process.env.SIMULATED_CLOCK === "on";
}

async function storedOffsetSeconds(): Promise<number> {
  const row = await db.simulatedClock.findUnique({ where: { id: CLOCK_ID }, select: { offsetSeconds: true } });
  return row?.offsetSeconds ?? 0;
}

/** The app's business time: real time, shifted by the simulated offset when the clock is on. */
export async function appNow(realNow: Date = new Date()): Promise<Date> {
  if (!clockEnabled()) return realNow;
  const offset = await storedOffsetSeconds();
  return new Date(realNow.getTime() + offset * 1000);
}

export type ClockState = { enabled: boolean; offsetSeconds: number; now: Date };

export async function getClock(realNow: Date = new Date()): Promise<ClockState> {
  if (!clockEnabled()) return { enabled: false, offsetSeconds: 0, now: realNow };
  const offsetSeconds = await storedOffsetSeconds();
  return { enabled: true, offsetSeconds, now: new Date(realNow.getTime() + offsetSeconds * 1000) };
}

async function writeOffset(actor: Actor, offsetSeconds: number): Promise<ServiceResult<ClockState>> {
  if (Math.abs(offsetSeconds) > MAX_OFFSET_SECONDS) return fail(CLOCK_OUT_OF_RANGE);
  await db.simulatedClock.upsert({
    where: { id: CLOCK_ID },
    create: { id: CLOCK_ID, offsetSeconds, updatedById: actor.id },
    update: { offsetSeconds, updatedById: actor.id },
  });
  return ok(await getClock());
}

const shiftSchema = z.coerce
  .number({ error: "Choose how far to move the clock." })
  .int({ error: "Choose how far to move the clock." })
  .refine((m) => m !== 0 && Math.abs(m) <= 366 * 24 * 60, { error: "Choose how far to move the clock." });

/** Moves the simulated clock by `minutes` (negative moves it back). Any signed-in role. */
export async function shiftClock(actor: Actor, minutes: unknown): Promise<ServiceResult<ClockState>> {
  assertRole(actor, ...ROLES);
  if (!clockEnabled()) return fail(CLOCK_DISABLED);
  const parsed = shiftSchema.safeParse(minutes);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid amount.");
  return writeOffset(actor, (await storedOffsetSeconds()) + parsed.data * 60);
}

const setSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Choose a date." }),
  time: z.string().regex(/^\d{2}:\d{2}$/, { error: "Choose a time." }),
});

/** Sets the simulated clock to a Malaysia-time date and time. It keeps ticking from there. */
export async function setClock(actor: Actor, input: unknown, realNow: Date = new Date()): Promise<ServiceResult<ClockState>> {
  assertRole(actor, ...ROLES);
  if (!clockEnabled()) return fail(CLOCK_DISABLED);
  const parsed = setSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Choose a date and time.");
  const target = parseKLDateTime(parsed.data.date, parsed.data.time);
  if (!target) return fail("Choose a valid date and time.");
  return writeOffset(actor, Math.round((target.getTime() - realNow.getTime()) / 1000));
}

/** Returns the clock to real time. */
export async function resetClock(actor: Actor): Promise<ServiceResult<ClockState>> {
  assertRole(actor, ...ROLES);
  if (!clockEnabled()) return fail(CLOCK_DISABLED);
  return writeOffset(actor, 0);
}
