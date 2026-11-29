import "server-only";
import * as z from "zod";
import type { Prisma, ReservationStatus, SettledVia } from "@/generated/prisma/client";
import { bookingFee, overstayFee } from "@/lib/booking/pricing";
import { checkInWindow, canCancel, type CheckInWindow } from "@/lib/booking/rules";
import { ACTIVE_STATUSES, assertTransition, RESERVATION_STATUSES } from "@/lib/booking/status";
import { blockedInterval, checkWindow, overlaps } from "@/lib/booking/window";
import { db } from "@/lib/db";
import type { Route } from "@/lib/map/route";
import type { Layout } from "@/lib/map/types";
import { formatRM } from "@/lib/money";
import { fail, ok, type ServiceResult } from "@/lib/result";
import { assertRole, type Actor } from "@/lib/roles";
import type { Settings } from "@/lib/settings";
import { formatKL, formatKLTime, parseKLDateTime } from "@/lib/time";
import { idSchema } from "@/lib/validation/auth";
import { appNow } from "@/services/clock";
import { addEntry, balanceOf, lockUser } from "@/services/credits";
import { getCarparkLayout } from "@/services/layouts";
import { getSettings } from "@/services/settings";

type Tx = Prisma.TransactionClient;

const MINUTE_MS = 60_000;
/**
 * READ COMMITTED so every read after taking a lock sees rows committed by the transaction
 * that held it. Under MariaDB's default REPEATABLE READ the snapshot is fixed at the first
 * plain read, so a waiting booking could miss a slot another booking just took.
 */
export const TX_OPTIONS = { timeout: 20_000, maxWait: 15_000, isolationLevel: "ReadCommitted" } as const;

export const RESERVATION_NOT_FOUND = "Booking not found.";
export const NO_SLOT_FREE = "No slot is free for that time. Try another time or carpark.";
export const INSUFFICIENT_CREDIT = "Not enough credit for this booking. Top up first.";
export const OUTSTANDING_UNPAID = "You have an unpaid overstay charge. Pay it before making a new booking.";
export const SLOT_STILL_OCCUPIED = "Your slot is still occupied by the previous car. Please wait or contact security.";

// ---------- input ----------

export const bookingInputSchema = z.object({
  carparkId: idSchema,
  vehicleId: z.coerce.number({ error: "Choose a vehicle." }).int().positive({ error: "Choose a vehicle." }),
  date: z.string({ error: "Choose a date." }).regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Choose a date." }),
  time: z.string({ error: "Choose a start time." }).regex(/^\d{2}:\d{2}$/, { error: "Choose a start time." }),
  durationMinutes: z.coerce.number({ error: "Choose a duration." }).int({ error: "Choose a duration." }),
});

type ParsedWindow = { carparkId: number; vehicleId: number; startAt: Date; endAt: Date; durationMinutes: number };

function parseBooking(input: unknown, now: Date, settings: Settings): ServiceResult<ParsedWindow> {
  const parsed = bookingInputSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return fail(issue?.message ?? "Invalid booking.", issue?.path[0]?.toString());
  }
  const { carparkId, vehicleId, date, time, durationMinutes } = parsed.data;
  const startAt = parseKLDateTime(date, time);
  if (!startAt) return fail("Choose a valid date and start time.", "time");
  const window = checkWindow(startAt, durationMinutes, now, settings);
  if (!window.ok) return fail(window.error, window.field);
  return ok({ carparkId, vehicleId, startAt, endAt: new Date(startAt.getTime() + durationMinutes * MINUTE_MS), durationMinutes });
}

// ---------- slot search ----------

type CandidateSlot = { id: number; label: string };

/** Assignable slots of a carpark, nearest to the entry gate first. With `lock`, the rows are locked FOR UPDATE. */
async function candidateSlots(tx: Tx, carparkId: number, lock: boolean): Promise<CandidateSlot[]> {
  const rows = lock
    ? await tx.$queryRaw<CandidateSlot[]>`
        SELECT id, label FROM Slot
        WHERE carparkId = ${carparkId} AND isBuffer = 0 AND isUnavailable = 0 AND routeDistance IS NOT NULL
        ORDER BY routeDistance, label, id
        FOR UPDATE`
    : await tx.$queryRaw<CandidateSlot[]>`
        SELECT id, label FROM Slot
        WHERE carparkId = ${carparkId} AND isBuffer = 0 AND isUnavailable = 0 AND routeDistance IS NOT NULL
        ORDER BY routeDistance, label, id`;
  return rows.map((r) => ({ id: Number(r.id), label: r.label }));
}

/** The nearest candidate slot with no active booking whose blocked interval (gap included) overlaps the window. */
async function firstFreeSlot(
  tx: Tx,
  slots: CandidateSlot[],
  startAt: Date,
  endAt: Date,
  gapMinutes: number,
  now: Date,
  excludeReservationId?: number,
): Promise<CandidateSlot | null> {
  if (slots.length === 0) return null;
  const gap = gapMinutes * MINUTE_MS;
  const blocking = await tx.reservation.findMany({
    where: {
      slotId: { in: slots.map((s) => s.id) },
      status: { in: [...ACTIVE_STATUSES] },
      id: excludeReservationId ? { not: excludeReservationId } : undefined,
      startAt: { lt: new Date(endAt.getTime() + gap) },
      // Checked-in bookings may run past their end (overstay), so they are filtered in code.
      OR: [{ endAt: { gt: new Date(startAt.getTime() - gap) } }, { status: "checked_in" }],
    },
    select: { slotId: true, startAt: true, endAt: true, status: true },
  });
  const wanted = { start: startAt.getTime(), end: endAt.getTime() };
  const taken = new Set(
    blocking.filter((r) => overlaps(blockedInterval(r, gapMinutes, now), wanted)).map((r) => r.slotId),
  );
  return slots.find((s) => !taken.has(s.id)) ?? null;
}

async function hasUnsettledCharge(client: Tx | typeof db, userId: number): Promise<boolean> {
  const count = await client.reservation.count({
    where: { userId, outstandingSen: { gt: 0 }, outstandingSettledAt: null },
  });
  return count > 0;
}

// ---------- status changes (the only place reservation status is written) ----------

async function transition(
  tx: Tx,
  res: { id: number; status: ReservationStatus },
  to: ReservationStatus,
  actorId: number | null,
  note: string,
  data: Prisma.ReservationUpdateManyMutationInput = {},
): Promise<void> {
  assertTransition(res.status, to);
  const { count } = await tx.reservation.updateMany({ where: { id: res.id, status: res.status }, data: { ...data, status: to } });
  if (count !== 1) throw new Error(`Reservation ${res.id} changed during the update.`);
  await tx.reservationEvent.create({
    data: { reservationId: res.id, fromStatus: res.status, toStatus: to, actorId, note },
  });
}

/** Locks a reservation row and returns it. The caller already holds the owner's user lock. */
async function lockReservation(tx: Tx, id: number) {
  await tx.$queryRaw`SELECT id FROM Reservation WHERE id = ${id} FOR UPDATE`;
  return tx.reservation.findUnique({ where: { id } });
}

/** Runs `fn` with the owner's credits and the reservation locked, in that order. */
async function withLockedReservation<T>(
  reservationId: number,
  ownerId: number | null,
  fn: (tx: Tx, res: NonNullable<Awaited<ReturnType<typeof lockReservation>>>) => Promise<ServiceResult<T>>,
): Promise<ServiceResult<T>> {
  const owner =
    ownerId ?? (await db.reservation.findUnique({ where: { id: reservationId }, select: { userId: true } }))?.userId;
  if (owner === undefined) return fail(RESERVATION_NOT_FOUND);
  return db.$transaction(async (tx) => {
    await lockUser(tx, owner);
    const res = await lockReservation(tx, reservationId);
    if (!res || res.userId !== owner) return fail<T>(RESERVATION_NOT_FOUND);
    return fn(tx, res);
  }, TX_OPTIONS);
}

// ---------- customer actions ----------

export type Quote = {
  startAt: Date;
  endAt: Date;
  durationMinutes: number;
  hourlyRateSen: number;
  feeSen: number;
  balanceSen: number;
  enoughCredit: boolean;
  slotAvailable: boolean;
};

/** Price and availability preview for the booking form. Nothing is locked or written. */
export async function quoteReservation(actor: Actor, input: unknown, nowArg?: Date): Promise<ServiceResult<Quote>> {
  const now = nowArg ?? (await appNow());
  assertRole(actor, "customer");
  const settings = await getSettings();
  const parsed = parseBooking(input, now, settings);
  if (!parsed.ok) return parsed;
  const { carparkId, startAt, endAt, durationMinutes } = parsed.data;
  const carpark = await db.carpark.findUnique({ where: { id: carparkId }, select: { hourlyRateSen: true } });
  if (!carpark) return fail("Carpark not found.", "carparkId");

  const slots = await candidateSlots(db, carparkId, false);
  const free = await firstFreeSlot(db, slots, startAt, endAt, settings.gapMinutes, now);
  const feeSen = bookingFee(carpark.hourlyRateSen, startAt, endAt);
  const balanceSen = await balanceOf(actor.id);
  return ok({
    startAt,
    endAt,
    durationMinutes,
    hourlyRateSen: carpark.hourlyRateSen,
    feeSen,
    balanceSen,
    enoughCredit: balanceSen >= feeSen,
    slotAvailable: free !== null,
  });
}

export type BookingConfirmation = { id: number; slotLabel: string; feeSen: number; balanceSen: number };

/**
 * Books the free, non-buffer slot with the shortest route and deducts the fee from credits.
 * Runs in one transaction: user row (credits), carpark row and candidate slot rows are locked
 * FOR UPDATE, so two bookings can never take the same slot or spend the same credit.
 */
export async function createReservation(
  actor: Actor,
  input: unknown,
  nowArg?: Date,
): Promise<ServiceResult<BookingConfirmation>> {
  const now = nowArg ?? (await appNow());
  assertRole(actor, "customer");
  const settings = await getSettings();
  const parsed = parseBooking(input, now, settings);
  if (!parsed.ok) return parsed;
  const { carparkId, vehicleId, startAt, endAt } = parsed.data;

  const vehicle = await db.vehicle.findFirst({ where: { id: vehicleId, userId: actor.id }, select: { plateNumber: true } });
  if (!vehicle) return fail("Choose one of your vehicles.", "vehicleId");

  return db.$transaction(async (tx): Promise<ServiceResult<BookingConfirmation>> => {
    await lockUser(tx, actor.id);
    if (await hasUnsettledCharge(tx, actor.id)) return fail(OUTSTANDING_UNPAID);

    const carparks = await tx.$queryRaw<{ hourlyRateSen: number }[]>`
      SELECT hourlyRateSen FROM Carpark WHERE id = ${carparkId} FOR UPDATE`;
    if (carparks.length === 0) return fail("Carpark not found.", "carparkId");
    const hourlyRateSen = Number(carparks[0]!.hourlyRateSen);

    const slots = await candidateSlots(tx, carparkId, true);
    const slot = await firstFreeSlot(tx, slots, startAt, endAt, settings.gapMinutes, now);
    if (!slot) return fail(NO_SLOT_FREE);

    const feeSen = bookingFee(hourlyRateSen, startAt, endAt);
    const balance = await balanceOf(actor.id, tx);
    if (balance < feeSen) return fail(INSUFFICIENT_CREDIT);

    const reservation = await tx.reservation.create({
      data: {
        userId: actor.id,
        carparkId,
        slotId: slot.id,
        slotLabel: slot.label,
        vehicleId,
        plateNumber: vehicle.plateNumber,
        startAt,
        endAt,
        status: "booked",
        hourlyRateSen,
        feeSen,
      },
      select: { id: true },
    });
    await tx.reservationEvent.create({
      data: { reservationId: reservation.id, fromStatus: null, toStatus: "booked", actorId: actor.id, note: `Booked slot ${slot.label}` },
    });
    if (feeSen > 0) {
      await addEntry(tx, {
        userId: actor.id,
        amountSen: -feeSen,
        kind: "booking_charge",
        note: `Booking #${reservation.id}, slot ${slot.label}`,
        reservationId: reservation.id,
        createdById: actor.id,
      });
    }
    return ok({ id: reservation.id, slotLabel: slot.label, feeSen, balanceSen: balance - feeSen });
  }, TX_OPTIONS);
}

/** Cancels a booking up to the cut-off before its start and refunds the full fee as credits. */
export async function cancelReservation(actor: Actor, reservationId: unknown, nowArg?: Date): Promise<ServiceResult<null>> {
  const now = nowArg ?? (await appNow());
  assertRole(actor, "customer");
  const id = idSchema.safeParse(reservationId);
  if (!id.success) return fail(RESERVATION_NOT_FOUND);
  const settings = await getSettings();
  return withLockedReservation(id.data, actor.id, async (tx, res) => {
    if (res.status !== "booked") return fail("Only a booking that has not started can be cancelled.");
    if (!canCancel(res.startAt, now, settings.cancelCutoffMinutes)) {
      return fail(`Bookings can only be cancelled up to ${settings.cancelCutoffMinutes} minutes before the start.`);
    }
    await transition(tx, res, "cancelled", actor.id, "Cancelled by customer");
    if (res.feeSen > 0) {
      await addEntry(tx, {
        userId: res.userId,
        amountSen: res.feeSen,
        kind: "cancellation_refund",
        note: `Refund for booking #${res.id}`,
        reservationId: res.id,
        createdById: actor.id,
      });
    }
    return ok(null);
  });
}

export async function checkIn(actor: Actor, reservationId: unknown, nowArg?: Date): Promise<ServiceResult<null>> {
  const now = nowArg ?? (await appNow());
  assertRole(actor, "customer");
  const id = idSchema.safeParse(reservationId);
  if (!id.success) return fail(RESERVATION_NOT_FOUND);
  const settings = await getSettings();
  return withLockedReservation(id.data, actor.id, async (tx, res) => {
    if (res.status !== "booked") return fail("This booking cannot be checked in.");
    const window = checkInWindow(res.startAt, now, settings.earlyCheckInMinutes, settings.gracePeriodMinutes);
    if (window === "early") {
      return fail(`Check-in opens ${settings.earlyCheckInMinutes} minutes before your start time (${formatKL(res.startAt)}).`);
    }
    if (window === "late") return fail("The check-in period for this booking has ended.");
    if (res.slotId === null) return fail("Your slot is no longer available. Please contact security.");
    const occupied = await tx.reservation.count({ where: { slotId: res.slotId, status: "checked_in", id: { not: res.id } } });
    if (occupied > 0) return fail(SLOT_STILL_OCCUPIED);
    await transition(tx, res, "checked_in", actor.id, "Checked in", { checkedInAt: now });
    return ok(null);
  });
}

export type CheckOutResult = { overstayFeeSen: number; fromCreditsSen: number; outstandingSen: number };

/** Ends a checked-in booking. Overstay is charged from credits; any shortfall is left outstanding. */
async function complete(
  tx: Tx,
  res: { id: number; userId: number; status: ReservationStatus; endAt: Date; hourlyRateSen: number },
  leftAt: Date,
  actorId: number,
  note: string,
  settings: Settings,
): Promise<CheckOutResult> {
  const fee = overstayFee(res.hourlyRateSen, settings.overstayRatePercent, res.endAt, leftAt);
  const balance = await balanceOf(res.userId, tx);
  const fromCredits = Math.min(Math.max(balance, 0), fee);
  const outstanding = fee - fromCredits;
  await transition(tx, res, "completed", actorId, note, {
    checkedOutAt: leftAt,
    overstayFeeSen: fee,
    overstayFromCreditsSen: fromCredits,
    outstandingSen: outstanding,
  });
  if (fromCredits > 0) {
    await addEntry(tx, {
      userId: res.userId,
      amountSen: -fromCredits,
      kind: "overstay_charge",
      note: `Overstay on booking #${res.id}`,
      reservationId: res.id,
      createdById: actorId,
    });
  }
  return { overstayFeeSen: fee, fromCreditsSen: fromCredits, outstandingSen: outstanding };
}

export async function checkOut(actor: Actor, reservationId: unknown, nowArg?: Date): Promise<ServiceResult<CheckOutResult>> {
  const now = nowArg ?? (await appNow());
  assertRole(actor, "customer");
  const id = idSchema.safeParse(reservationId);
  if (!id.success) return fail(RESERVATION_NOT_FOUND);
  const settings = await getSettings();
  return withLockedReservation(id.data, actor.id, async (tx, res) => {
    if (res.status !== "checked_in") return fail("Only a checked-in booking can be checked out.");
    return ok(await complete(tx, res, now, actor.id, "Checked out", settings));
  });
}

/** Security (or admin) confirms a checked-in car has left without checking out. */
export async function confirmVehicleLeft(actor: Actor, reservationId: unknown, nowArg?: Date): Promise<ServiceResult<CheckOutResult>> {
  const now = nowArg ?? (await appNow());
  assertRole(actor, "security", "admin");
  const id = idSchema.safeParse(reservationId);
  if (!id.success) return fail(RESERVATION_NOT_FOUND);
  const settings = await getSettings();
  return withLockedReservation(id.data, null, async (tx, res) => {
    if (res.status !== "checked_in") return fail("Only a checked-in booking can be closed.");
    return ok(await complete(tx, res, now, actor.id, "Vehicle left, confirmed by security", settings));
  });
}

const SETTLED_NOTE: Record<SettledVia, string> = {
  gate_card: "paid at the exit gate by card (simulated)",
  office: "paid at the security office",
};

/**
 * Settles an outstanding overstay charge. The customer pays by card at the exit gate (simulated);
 * security or an admin records a payment made at the office.
 */
export async function settleOutstanding(actor: Actor, reservationId: unknown, via: SettledVia, nowArg?: Date): Promise<ServiceResult<null>> {
  const now = nowArg ?? (await appNow());
  if (via === "gate_card") assertRole(actor, "customer");
  else assertRole(actor, "security", "admin");
  const id = idSchema.safeParse(reservationId);
  if (!id.success) return fail(RESERVATION_NOT_FOUND);
  return withLockedReservation(id.data, actor.role === "customer" ? actor.id : null, async (tx, res) => {
    if (res.outstandingSen <= 0 || res.outstandingSettledAt) return fail("There is nothing left to pay on this booking.");
    await tx.reservation.update({
      where: { id: res.id },
      data: { outstandingSettledAt: now, settledVia: via, settledById: actor.id },
    });
    await tx.reservationEvent.create({
      data: {
        reservationId: res.id,
        fromStatus: res.status,
        toStatus: res.status,
        actorId: actor.id,
        note: `Outstanding ${formatRM(res.outstandingSen)} ${SETTLED_NOTE[via]}`,
      },
    });
    return ok(null);
  });
}

// ---------- timed rules (run by services/jobs.ts; the actor is the system) ----------

/**
 * Marks booked reservations that were not checked in within the grace period as No-show.
 * No refund is given. Each one is re-checked under the same locks check-in takes, so a
 * check-in and the job can never both succeed.
 */
export async function markNoShows(now: Date, settings?: Settings): Promise<number> {
  const s = settings ?? (await getSettings());
  const cutoff = new Date(now.getTime() - s.gracePeriodMinutes * MINUTE_MS);
  const due = await db.reservation.findMany({
    where: { status: "booked", startAt: { lt: cutoff } },
    select: { id: true, userId: true },
    orderBy: { id: "asc" },
  });
  let count = 0;
  for (const r of due) {
    const result = await withLockedReservation(r.id, r.userId, async (tx, res) => {
      if (res.status !== "booked") return fail<null>("Already handled.");
      if (checkInWindow(res.startAt, now, s.earlyCheckInMinutes, s.gracePeriodMinutes) !== "late") return fail<null>("Not due.");
      await transition(tx, res, "no_show", null, `No-show: not checked in within ${s.gracePeriodMinutes} minutes of the start`);
      return ok(null);
    });
    if (result.ok) count += 1;
  }
  return count;
}

/** Flags checked-in bookings still parked after their end time. The status does not change. */
export async function flagOverstays(now: Date): Promise<number> {
  const due = await db.reservation.findMany({
    where: { status: "checked_in", endAt: { lt: now }, overstayFlaggedAt: null },
    select: { id: true, userId: true },
    orderBy: { id: "asc" },
  });
  let count = 0;
  for (const r of due) {
    const result = await withLockedReservation(r.id, r.userId, async (tx, res) => {
      if (res.status !== "checked_in" || res.overstayFlaggedAt || res.endAt.getTime() >= now.getTime()) {
        return fail<null>("Not due.");
      }
      await tx.reservation.update({ where: { id: res.id }, data: { overstayFlaggedAt: now } });
      await tx.reservationEvent.create({
        data: {
          reservationId: res.id,
          fromStatus: res.status,
          toStatus: res.status,
          actorId: null,
          note: `Overstay flagged: still parked after ${formatKLTime(res.endAt)}`,
        },
      });
      return ok(null);
    });
    if (result.ok) count += 1;
  }
  return count;
}

// ---------- reads ----------

export type ReservationSummary = {
  id: number;
  carparkId: number;
  carparkName: string;
  slotLabel: string;
  plateNumber: string;
  startAt: Date;
  endAt: Date;
  status: ReservationStatus;
  feeSen: number;
  overstayFeeSen: number;
  outstandingSen: number;
  outstandingSettledAt: Date | null;
  overstayFlaggedAt: Date | null;
  hourlyRateSen: number;
};

const summarySelect = {
  id: true,
  carparkId: true,
  slotLabel: true,
  plateNumber: true,
  startAt: true,
  endAt: true,
  status: true,
  feeSen: true,
  overstayFeeSen: true,
  outstandingSen: true,
  outstandingSettledAt: true,
  overstayFlaggedAt: true,
  hourlyRateSen: true,
  carpark: { select: { name: true } },
} as const;

function toSummary<T extends { carpark: { name: string } }>(r: T) {
  const { carpark, ...rest } = r;
  return { ...rest, carparkName: carpark.name };
}

export async function listMyReservations(actor: Actor): Promise<ReservationSummary[]> {
  assertRole(actor, "customer");
  const rows = await db.reservation.findMany({
    where: { userId: actor.id },
    orderBy: [{ startAt: "desc" }, { id: "desc" }],
    take: 100,
    select: summarySelect,
  });
  return rows.map(toSummary);
}

export type ReservationActions = {
  cancel: boolean;
  checkIn: CheckInWindow | null;
  checkOut: boolean;
  payOutstanding: boolean;
};

export type ReservationDetail = ReservationSummary & {
  checkedInAt: Date | null;
  checkedOutAt: Date | null;
  overstayFromCreditsSen: number;
  settledVia: SettledVia | null;
  events: { id: number; note: string; toStatus: ReservationStatus; createdAt: Date }[];
  layout: Layout | null;
  slotKey: string | null;
  route: Route | null;
  actions: ReservationActions;
  /** The app's current time (simulated when the test clock is on). */
  now: Date;
  /** For a checked-in booking past its end: the overstay charge if the car left now. */
  overstaySoFarSen: number;
  settings: Pick<Settings, "cancelCutoffMinutes" | "earlyCheckInMinutes" | "gracePeriodMinutes" | "overstayRatePercent">;
};

/** One of the customer's own reservations, with its map and route. Another customer's looks not found. */
export async function getMyReservation(actor: Actor, reservationId: unknown, nowArg?: Date): Promise<ReservationDetail | null> {
  const now = nowArg ?? (await appNow());
  assertRole(actor, "customer");
  const id = idSchema.safeParse(reservationId);
  if (!id.success) return null;
  const r = await db.reservation.findFirst({
    where: { id: id.data, userId: actor.id },
    select: {
      ...summarySelect,
      slotId: true,
      checkedInAt: true,
      checkedOutAt: true,
      overstayFromCreditsSen: true,
      settledVia: true,
      events: { orderBy: { id: "asc" }, select: { id: true, note: true, toStatus: true, createdAt: true } },
    },
  });
  if (!r) return null;
  const settings = await getSettings();
  const carpark = await getCarparkLayout(actor, r.carparkId);
  const slotKey = r.slotId ? `slot${r.slotId}` : null;
  const { slotId: _slotId, ...rest } = r;
  void _slotId;
  return {
    ...toSummary(rest),
    layout: carpark?.layout ?? null,
    slotKey,
    route: slotKey ? (carpark?.routes[slotKey] ?? null) : null,
    actions: {
      cancel: r.status === "booked" && canCancel(r.startAt, now, settings.cancelCutoffMinutes),
      checkIn: r.status === "booked" ? checkInWindow(r.startAt, now, settings.earlyCheckInMinutes, settings.gracePeriodMinutes) : null,
      checkOut: r.status === "checked_in",
      payOutstanding: r.outstandingSen > 0 && r.outstandingSettledAt === null,
    },
    now,
    overstaySoFarSen:
      r.status === "checked_in" ? overstayFee(r.hourlyRateSen, settings.overstayRatePercent, r.endAt, now) : 0,
    settings: {
      cancelCutoffMinutes: settings.cancelCutoffMinutes,
      earlyCheckInMinutes: settings.earlyCheckInMinutes,
      gracePeriodMinutes: settings.gracePeriodMinutes,
      overstayRatePercent: settings.overstayRatePercent,
    },
  };
}

export type StaffReservation = ReservationSummary & { customer: { id: number; name: string; email: string } };

const staffSelect = { ...summarySelect, user: { select: { id: true, name: true, email: true } } } as const;

function toStaff(r: Prisma.ReservationGetPayload<{ select: typeof staffSelect }>): StaffReservation {
  const { user, ...rest } = r;
  return { ...toSummary(rest), customer: user };
}

const statusFilterSchema = z.enum(RESERVATION_STATUSES).optional();

/** All reservations, newest first, optionally filtered by status. Security and admin. */
export async function listReservations(actor: Actor, status?: unknown): Promise<StaffReservation[]> {
  assertRole(actor, "security", "admin");
  const filter = statusFilterSchema.safeParse(status || undefined);
  const rows = await db.reservation.findMany({
    where: filter.success && filter.data ? { status: filter.data } : {},
    orderBy: [{ startAt: "desc" }, { id: "desc" }],
    take: 200,
    select: staffSelect,
  });
  return rows.map(toStaff);
}

/** Checked-in bookings past their end time: cars that are overstaying. */
export async function listOverstays(
  actor: Actor,
  nowArg?: Date,
): Promise<(StaffReservation & { overstaySoFarSen: number; overMinutes: number })[]> {
  assertRole(actor, "security", "admin");
  const now = nowArg ?? (await appNow());
  const settings = await getSettings();
  const rows = await db.reservation.findMany({
    where: { status: "checked_in", endAt: { lt: now } },
    orderBy: { endAt: "asc" },
    select: staffSelect,
  });
  return rows.map((r) => ({
    ...toStaff(r),
    overstaySoFarSen: overstayFee(r.hourlyRateSen, settings.overstayRatePercent, r.endAt, now),
    overMinutes: Math.floor((now.getTime() - r.endAt.getTime()) / MINUTE_MS),
  }));
}

/** Completed bookings with an overstay charge that credits did not cover and nobody has paid yet. */
export async function listUnsettled(actor: Actor): Promise<StaffReservation[]> {
  assertRole(actor, "security", "admin");
  const rows = await db.reservation.findMany({
    where: { outstandingSen: { gt: 0 }, outstandingSettledAt: null },
    orderBy: { checkedOutAt: "asc" },
    select: staffSelect,
  });
  return rows.map(toStaff);
}

/** Whether the customer owes an unpaid overstay charge (blocks new bookings). */
export async function hasOutstanding(actor: Actor): Promise<boolean> {
  assertRole(actor, "customer");
  return hasUnsettledCharge(db, actor.id);
}
