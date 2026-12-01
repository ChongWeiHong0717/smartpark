import "server-only";
import { db } from "@/lib/db";
import { assertRole, type Actor } from "@/lib/roles";
import { fail, isUniqueViolation, ok, type ServiceResult } from "@/lib/result";
import { idSchema } from "@/lib/validation/auth";
import { carparkDetailsSchema } from "@/lib/validation/map";
import { freeNowByCarpark } from "@/services/occupancy";

export const NAME_TAKEN = "Another carpark already has this name.";
export const CARPARK_NOT_FOUND = "Carpark not found.";
export const CARPARK_HAS_BOOKINGS = "This carpark has bookings, so it cannot be deleted.";

export type CarparkSummary = {
  id: number;
  name: string;
  hourlyRateSen: number;
  slotCount: number;
  bufferCount: number;
  unavailableCount: number;
  unreachableCount: number;
  /** Slots that booking could assign: reachable, not buffer, not unavailable. */
  assignableCount: number;
  /** Assignable slots with no car, booking or open report on them right now. */
  freeNowCount: number;
};

export type CarparkDetails = { id: number; name: string; hourlyRateSen: number };

/** Input as typed into the form: name and hourly rate in RM (e.g. "3.50"). */
export type CarparkDetailsInput = { name: unknown; hourlyRate: unknown };

const select = { id: true, name: true, hourlyRateSen: true } as const;

export async function listCarparks(actor: Actor, now?: Date): Promise<CarparkSummary[]> {
  assertRole(actor, "customer", "security", "admin");
  const carparks = await db.carpark.findMany({
    orderBy: { name: "asc" },
    include: { slots: { select: { isBuffer: true, isUnavailable: true, routeDistance: true } } },
  });
  const freeNow = await freeNowByCarpark(
    carparks.map((c) => c.id),
    now,
  );
  return carparks.map((c) => ({
    freeNowCount: freeNow.get(c.id) ?? 0,
    id: c.id,
    name: c.name,
    hourlyRateSen: c.hourlyRateSen,
    slotCount: c.slots.length,
    bufferCount: c.slots.filter((s) => s.isBuffer).length,
    unavailableCount: c.slots.filter((s) => s.isUnavailable).length,
    unreachableCount: c.slots.filter((s) => s.routeDistance === null).length,
    assignableCount: c.slots.filter((s) => !s.isBuffer && !s.isUnavailable && s.routeDistance !== null).length,
  }));
}

function parseDetails(input: CarparkDetailsInput) {
  const parsed = carparkDetailsSchema.safeParse(input);
  if (parsed.success) return { ok: true as const, data: { name: parsed.data.name, hourlyRateSen: parsed.data.hourlyRate } };
  const issue = parsed.error.issues[0];
  return { ok: false as const, error: issue?.message ?? "Invalid input.", field: issue?.path[0]?.toString() };
}

/** Creates a carpark with an empty layout (default grid size). */
export async function createCarpark(actor: Actor, input: CarparkDetailsInput): Promise<ServiceResult<CarparkDetails>> {
  assertRole(actor, "admin");
  const details = parseDetails(input);
  if (!details.ok) return fail(details.error, details.field);
  try {
    return ok(await db.carpark.create({ data: details.data, select }));
  } catch (error) {
    if (isUniqueViolation(error)) return fail(NAME_TAKEN, "name");
    throw error;
  }
}

export async function updateCarpark(
  actor: Actor,
  carparkId: unknown,
  input: CarparkDetailsInput,
): Promise<ServiceResult<CarparkDetails>> {
  assertRole(actor, "admin");
  const id = idSchema.safeParse(carparkId);
  if (!id.success) return fail(CARPARK_NOT_FOUND);
  const details = parseDetails(input);
  if (!details.ok) return fail(details.error, details.field);
  try {
    const { count } = await db.carpark.updateMany({ where: { id: id.data }, data: details.data });
    if (count === 0) return fail(CARPARK_NOT_FOUND);
    return ok({ id: id.data, ...details.data });
  } catch (error) {
    if (isUniqueViolation(error)) return fail(NAME_TAKEN, "name");
    throw error;
  }
}

/** Deletes a carpark with its layout, slots and navigation graph. Carparks with booking history are kept. */
export async function deleteCarpark(actor: Actor, carparkId: unknown): Promise<ServiceResult<null>> {
  assertRole(actor, "admin");
  const id = idSchema.safeParse(carparkId);
  if (!id.success) return fail(CARPARK_NOT_FOUND);
  const bookings = await db.reservation.count({ where: { carparkId: id.data } });
  if (bookings > 0) return fail(CARPARK_HAS_BOOKINGS);
  const { count } = await db.carpark.deleteMany({ where: { id: id.data } });
  return count === 1 ? ok(null) : fail(CARPARK_NOT_FOUND);
}
