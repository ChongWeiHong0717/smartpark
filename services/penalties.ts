import "server-only";
import type { PenaltyReason, Prisma, ReservationStatus, SettledVia } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { formatRM } from "@/lib/money";
import { fail, ok, type ServiceResult } from "@/lib/result";
import { assertRole, type Actor } from "@/lib/roles";
import type { Settings } from "@/lib/settings";
import { idSchema } from "@/lib/validation/auth";
import { appNow } from "@/services/clock";
import { notify } from "@/services/notifications";

type Tx = Prisma.TransactionClient;

export const PENALTY_UNPAID = "You have an unpaid penalty. Pay it on the website or at the security office first.";
export const PENALTY_NOT_FOUND = "Penalty not found.";

/** Unpaid penalties that block this customer (check-out and new bookings). */
export async function hasUnpaidPenalty(client: Tx | typeof db, userId: number): Promise<boolean> {
  return (await client.penalty.count({ where: { userId, settledAt: null } })) > 0;
}

/**
 * Records the flat overstay penalty for a checked-in booking past its end, once per booking.
 * The caller holds the owner's user lock. Does nothing when the penalty is set to 0.
 */
export async function ensureOverstayPenalty(
  tx: Tx,
  res: { id: number; userId: number; plateNumber: string; endAt: Date; status: ReservationStatus },
  now: Date,
  settings: Settings,
): Promise<{ id: number; created: boolean } | null> {
  if (now.getTime() <= res.endAt.getTime()) return null;
  const existing = await tx.penalty.findFirst({ where: { reservationId: res.id, reason: "overstay" }, select: { id: true } });
  if (existing) return { id: existing.id, created: false };
  if (settings.overstayPenaltySen <= 0) return null;
  const penalty = await tx.penalty.create({
    data: {
      plateNumber: res.plateNumber,
      userId: res.userId,
      reason: "overstay",
      amountSen: settings.overstayPenaltySen,
      reservationId: res.id,
      issuedAt: now,
    },
    select: { id: true },
  });
  await tx.reservationEvent.create({
    data: {
      reservationId: res.id,
      fromStatus: res.status,
      toStatus: res.status,
      actorId: null,
      note: `Overstay penalty of ${formatRM(settings.overstayPenaltySen)} recorded`,
    },
  });
  await notify(tx, res.userId, {
    title: "Overstay fine",
    body: `Your booking for ${res.plateNumber} ran past its end time, so a ${formatRM(settings.overstayPenaltySen)} fine was recorded. Pay it to check out and make new bookings.`,
    link: "/customer/penalties",
  });
  return { id: penalty.id, created: true };
}

async function settle(actor: Actor, penaltyId: unknown, via: SettledVia, ownerOnly: boolean, now: Date): Promise<ServiceResult<null>> {
  const id = idSchema.safeParse(penaltyId);
  if (!id.success) return fail(PENALTY_NOT_FOUND);
  const penalty = await db.penalty.findUnique({ where: { id: id.data }, select: { userId: true, settledAt: true } });
  if (!penalty || (ownerOnly && penalty.userId !== actor.id)) return fail(PENALTY_NOT_FOUND);
  if (penalty.settledAt) return fail("This penalty is already paid.");
  // Conditional update: two payments of the same penalty can never both succeed.
  const { count } = await db.penalty.updateMany({
    where: { id: id.data, settledAt: null },
    data: { settledAt: now, settledVia: via, settledById: actor.id },
  });
  return count === 1 ? ok(null) : fail("This penalty is already paid.");
}

/** The customer pays their own penalty by card on the website (simulated payment). */
export async function payPenaltyOnline(actor: Actor, penaltyId: unknown, nowArg?: Date): Promise<ServiceResult<null>> {
  assertRole(actor, "customer");
  return settle(actor, penaltyId, "online_card", true, nowArg ?? (await appNow()));
}

/** Security or an admin records a penalty paid at the security office. */
export async function recordPenaltyPaidAtOffice(actor: Actor, penaltyId: unknown, nowArg?: Date): Promise<ServiceResult<null>> {
  assertRole(actor, "security", "admin");
  return settle(actor, penaltyId, "office", false, nowArg ?? (await appNow()));
}

export type PenaltyRow = {
  id: number;
  plateNumber: string;
  reason: PenaltyReason;
  amountSen: number;
  issuedAt: Date;
  settledAt: Date | null;
  settledVia: SettledVia | null;
  reservationId: number | null;
  violationReportId: number | null;
};

const penaltySelect = {
  id: true,
  plateNumber: true,
  reason: true,
  amountSen: true,
  issuedAt: true,
  settledAt: true,
  settledVia: true,
  reservationId: true,
  violationReportId: true,
} as const;

export async function listMyPenalties(actor: Actor): Promise<PenaltyRow[]> {
  assertRole(actor, "customer");
  return db.penalty.findMany({ where: { userId: actor.id }, orderBy: [{ issuedAt: "desc" }, { id: "desc" }], take: 100, select: penaltySelect });
}

export type StaffPenaltyRow = PenaltyRow & { customer: { id: number; name: string; email: string } | null };

/** Every unpaid penalty, oldest first, including those on unregistered plates. Security and admin. */
export async function listUnpaidPenalties(actor: Actor): Promise<StaffPenaltyRow[]> {
  assertRole(actor, "security", "admin");
  const rows = await db.penalty.findMany({
    where: { settledAt: null },
    orderBy: [{ issuedAt: "asc" }, { id: "asc" }],
    select: { ...penaltySelect, user: { select: { id: true, name: true, email: true } } },
  });
  return rows.map(({ user, ...rest }) => ({ ...rest, customer: user }));
}

export type BlockedCustomer = {
  id: number;
  name: string;
  email: string;
  unpaidPenalties: { id: number; reason: PenaltyReason; amountSen: number; plateNumber: string; issuedAt: Date }[];
  unpaidOverstay: { reservationId: number; amountSen: number; plateNumber: string }[];
  totalOwedSen: number;
};

/** Customers who cannot check out or book: unpaid penalties or unpaid overstay charges. Admin only. */
export async function listBlockedCustomers(actor: Actor): Promise<BlockedCustomer[]> {
  assertRole(actor, "admin");
  const users = await db.user.findMany({
    where: {
      OR: [
        { penalties: { some: { settledAt: null } } },
        { reservations: { some: { outstandingSen: { gt: 0 }, outstandingSettledAt: null } } },
      ],
    },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      email: true,
      penalties: {
        where: { settledAt: null },
        orderBy: { issuedAt: "asc" },
        select: { id: true, reason: true, amountSen: true, plateNumber: true, issuedAt: true },
      },
      reservations: {
        where: { outstandingSen: { gt: 0 }, outstandingSettledAt: null },
        orderBy: { id: "asc" },
        select: { id: true, outstandingSen: true, plateNumber: true },
      },
    },
  });
  return users.map((u) => {
    const unpaidOverstay = u.reservations.map((r) => ({ reservationId: r.id, amountSen: r.outstandingSen, plateNumber: r.plateNumber }));
    const totalOwedSen =
      u.penalties.reduce((s, p) => s + p.amountSen, 0) + unpaidOverstay.reduce((s, r) => s + r.amountSen, 0);
    return { id: u.id, name: u.name, email: u.email, unpaidPenalties: u.penalties, unpaidOverstay, totalOwedSen };
  });
}
