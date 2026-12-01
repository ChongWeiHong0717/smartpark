import "server-only";
import { slotStatusAt, type SlotBooking, type SlotReport, type SlotStatus } from "@/lib/booking/occupancy";
import { db } from "@/lib/db";
import { assertRole, type Actor } from "@/lib/roles";
import { idSchema } from "@/lib/validation/auth";
import { OPEN_REPORT_STATUSES } from "@/lib/violations/status";
import { appNow } from "@/services/clock";
import { getSettings } from "@/services/settings";

const MINUTE_MS = 60_000;

export type OccupancyCounts = { freeNow: number; reserved: number; occupied: number; unavailable: number; buffer: number };

/** Why a slot is taken. Shown to security and admins only. */
export type SlotDetail =
  | { kind: "booking"; reservationId: number; plateNumber: string; startAt: Date; endAt: Date; overstaying: boolean }
  | { kind: "report"; reportId: number; until: Date };

export type LiveSlot = { key: string; label: string; status: SlotStatus; isBuffer: boolean; detail: SlotDetail | null };

export type LiveOccupancy = {
  asOf: Date;
  statusByKey: Record<string, SlotStatus>;
  counts: OccupancyCounts;
  /** Taken slots with plates and bookings: empty for customers. */
  taken: LiveSlot[];
};

type SlotRow = { id: number; carparkId: number; label: string; isBuffer: boolean; isUnavailable: boolean; routeDistance: number | null };

/** Statuses of the given carparks' slots at `now`, from active bookings and open reports. */
async function computeStatuses(carparkIds: number[], now: Date) {
  const settings = await getSettings();
  const gap = settings.gapMinutes * MINUTE_MS;
  const slots: SlotRow[] = await db.slot.findMany({
    where: { carparkId: { in: carparkIds } },
    orderBy: [{ label: "asc" }],
    select: { id: true, carparkId: true, label: true, isBuffer: true, isUnavailable: true, routeDistance: true },
  });
  const slotIds = slots.map((s) => s.id);
  const [bookings, reports] = await Promise.all([
    db.reservation.findMany({
      where: {
        slotId: { in: slotIds },
        OR: [
          // A checked-in car is on the slot whatever its booked times say (overstay, early check-in).
          { status: "checked_in" },
          {
            status: "booked",
            startAt: { lte: new Date(now.getTime() + gap) },
            endAt: { gt: new Date(now.getTime() - gap) },
          },
        ],
      },
      select: { id: true, slotId: true, status: true, startAt: true, endAt: true, plateNumber: true },
    }),
    db.violationReport.findMany({
      where: { slotId: { in: slotIds }, status: { in: [...OPEN_REPORT_STATUSES] }, slotBlockedUntil: { gt: now } },
      select: { id: true, slotId: true, submittedAt: true, slotBlockedUntil: true },
    }),
  ]);
  const bookingsBySlot = new Map<number, SlotBooking[]>();
  for (const b of bookings) bookingsBySlot.set(b.slotId!, [...(bookingsBySlot.get(b.slotId!) ?? []), b]);
  const reportsBySlot = new Map<number, SlotReport[]>();
  for (const r of reports) reportsBySlot.set(r.slotId!, [...(reportsBySlot.get(r.slotId!) ?? []), r]);

  return slots.map((slot) => ({
    slot,
    info: slotStatusAt(slot, bookingsBySlot.get(slot.id) ?? [], reportsBySlot.get(slot.id) ?? [], now, settings.gapMinutes),
  }));
}

function countStatuses(rows: Awaited<ReturnType<typeof computeStatuses>>): OccupancyCounts {
  const counts: OccupancyCounts = { freeNow: 0, reserved: 0, occupied: 0, unavailable: 0, buffer: 0 };
  for (const { slot, info } of rows) {
    if (slot.isBuffer) counts.buffer += 1;
    if (info.status === "available") {
      if (!slot.isBuffer && slot.routeDistance !== null) counts.freeNow += 1;
    } else {
      counts[info.status] += 1;
    }
  }
  return counts;
}

/**
 * Live slot statuses of one carpark for its map. Every signed-in role may look; plates and
 * bookings behind taken slots are only included for security and admins.
 */
export async function getLiveOccupancy(actor: Actor, carparkId: unknown, nowArg?: Date): Promise<LiveOccupancy | null> {
  assertRole(actor, "customer", "security", "admin");
  const id = idSchema.safeParse(carparkId);
  if (!id.success) return null;
  if (!(await db.carpark.count({ where: { id: id.data } }))) return null;
  const now = nowArg ?? (await appNow());
  const rows = await computeStatuses([id.data], now);
  const staff = actor.role !== "customer";

  const statusByKey: Record<string, SlotStatus> = {};
  const taken: LiveSlot[] = [];
  for (const { slot, info } of rows) {
    const key = `slot${slot.id}`;
    statusByKey[key] = info.status;
    if (!staff || (info.status !== "occupied" && info.status !== "reserved")) continue;
    const detail: SlotDetail =
      "report" in info
        ? { kind: "report", reportId: info.report.id, until: info.report.slotBlockedUntil }
        : {
            kind: "booking",
            reservationId: info.booking.id,
            plateNumber: info.booking.plateNumber,
            startAt: info.booking.startAt,
            endAt: info.booking.endAt,
            overstaying: info.booking.status === "checked_in" && info.booking.endAt.getTime() < now.getTime(),
          };
    taken.push({ key, label: slot.label, status: info.status, isBuffer: slot.isBuffer, detail });
  }
  return { asOf: now, statusByKey, counts: countStatuses(rows), taken };
}

/** Slots free right now (available, bookable: not buffer, reachable) per carpark id. */
export async function freeNowByCarpark(carparkIds: number[], nowArg?: Date): Promise<Map<number, number>> {
  const now = nowArg ?? (await appNow());
  const rows = await computeStatuses(carparkIds, now);
  const free = new Map<number, number>(carparkIds.map((id) => [id, 0]));
  for (const { slot, info } of rows) {
    if (info.status === "available" && !slot.isBuffer && slot.routeDistance !== null) {
      free.set(slot.carparkId, (free.get(slot.carparkId) ?? 0) + 1);
    }
  }
  return free;
}
