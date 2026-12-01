import "server-only";
import * as z from "zod";
import type { CompensationStatus } from "@/generated/prisma/client";
import { addMonths } from "@/lib/credits/expiry";
import { db } from "@/lib/db";
import { formatRM } from "@/lib/money";
import { fail, ok, type ServiceResult } from "@/lib/result";
import { assertRole, type Actor } from "@/lib/roles";
import { formatKL } from "@/lib/time";
import { idSchema } from "@/lib/validation/auth";
import { appNow } from "@/services/clock";
import { addEntry, lockUser } from "@/services/credits";
import { notify } from "@/services/notifications";
import { TX_OPTIONS } from "@/services/reservations";
import { getSettings } from "@/services/settings";

export const COMPENSATION_NOT_FOUND = "Compensation not found.";
export const COMPENSATION_DECIDED = "This compensation has already been decided.";

const decisionSchema = z.object({
  compensationId: idSchema,
  decision: z.enum(["approve", "decline"], { error: "Choose approve or decline." }),
  reason: z.string().trim().max(255, { error: "Keep the reason under 255 characters." }).optional().default(""),
});

export type CompensationDecision = { status: "approved" | "declined"; amountSen: number; expiresAt: Date | null };

/**
 * An administrator approves or declines compensation for an approved report. Approval adds the
 * credit to the reporter's ledger, expiring after the configured months from now; declining needs
 * a reason. Either way the reporter is notified. Pending -> approved/declined only, once.
 */
export async function decideCompensation(actor: Actor, input: unknown, nowArg?: Date): Promise<ServiceResult<CompensationDecision>> {
  const now = nowArg ?? (await appNow());
  assertRole(actor, "admin");
  const parsed = decisionSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    if (issue?.path[0] === "compensationId") return fail(COMPENSATION_NOT_FOUND);
    return fail(issue?.message ?? "Invalid decision.", issue?.path[0]?.toString());
  }
  const d = parsed.data;
  if (d.decision === "decline" && !d.reason) return fail("Give the reporter a reason for declining.", "reason");

  const owner = await db.compensation.findUnique({ where: { id: d.compensationId }, select: { userId: true } });
  if (!owner) return fail(COMPENSATION_NOT_FOUND);
  const settings = await getSettings();

  return db.$transaction(async (tx): Promise<ServiceResult<CompensationDecision>> => {
    // The reporter's credit lock first, as every credit change takes it; then the row.
    await lockUser(tx, owner.userId);
    await tx.$queryRaw`SELECT id FROM Compensation WHERE id = ${d.compensationId} FOR UPDATE`;
    const c = await tx.compensation.findUniqueOrThrow({
      where: { id: d.compensationId },
      include: { report: { select: { reservationId: true, slotLabel: true } } },
    });
    if (c.status !== "pending") return fail(COMPENSATION_DECIDED);
    const link = `/customer/reservations/${c.report.reservationId}`;

    if (d.decision === "decline") {
      await tx.compensation.update({
        where: { id: c.id },
        data: { status: "declined", decidedAt: now, decidedById: actor.id, declineReason: d.reason },
      });
      await notify(tx, c.userId, {
        title: "Compensation declined",
        body: `The ${formatRM(c.amountSen)} compensation for your report on slot ${c.report.slotLabel} was declined: ${d.reason}`,
        link,
      });
      return ok({ status: "declined", amountSen: c.amountSen, expiresAt: null });
    }

    const expiresAt = addMonths(now, settings.compensationExpiryMonths);
    const entry = await addEntry(tx, {
      userId: c.userId,
      amountSen: c.amountSen,
      kind: "compensation",
      note: `Compensation for report #${c.reportId}: ${c.hours} h at ${formatRM(c.hourlyRateSen)}/h (expires ${formatKL(expiresAt)})`,
      reservationId: c.report.reservationId,
      createdById: actor.id,
      expiresAt,
    });
    await tx.compensation.update({
      where: { id: c.id },
      data: { status: "approved", decidedAt: now, decidedById: actor.id, creditEntryId: entry.id, declineReason: null },
    });
    await notify(tx, c.userId, {
      title: "Compensation added",
      body: `${formatRM(c.amountSen)} compensation for your report on slot ${c.report.slotLabel} has been added to your credits (expires ${formatKL(expiresAt)}).`,
      link,
    });
    return ok({ status: "approved", amountSen: c.amountSen, expiresAt });
  }, TX_OPTIONS);
}

export type CompensationRow = {
  id: number;
  status: CompensationStatus;
  amountSen: number;
  hours: number;
  hourlyRateSen: number;
  createdAt: Date;
  decidedAt: Date | null;
  declineReason: string | null;
  reporter: { id: number; name: string; email: string };
  report: { id: number; slotLabel: string; carparkName: string; offenderPlate: string | null; decisionReason: string | null };
  /** Earlier compensation decisions for the same reporter, to spot people reporting for fun. */
  reporterHistory: { approved: number; declined: number; pending: number };
};

/** Compensation waiting for a decision (oldest first), then the latest decided ones. Admin only. */
export async function listCompensation(actor: Actor): Promise<{ pending: CompensationRow[]; recent: CompensationRow[] }> {
  assertRole(actor, "admin");
  const select = {
    id: true,
    status: true,
    amountSen: true,
    hours: true,
    hourlyRateSen: true,
    createdAt: true,
    decidedAt: true,
    declineReason: true,
    userId: true,
    user: { select: { id: true, name: true, email: true } },
    report: {
      select: {
        id: true,
        slotLabel: true,
        offenderPlate: true,
        decisionReason: true,
        reservation: { select: { carpark: { select: { name: true } } } },
      },
    },
  } as const;
  const [pending, recent] = await Promise.all([
    db.compensation.findMany({ where: { status: "pending" }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select }),
    db.compensation.findMany({ where: { status: { not: "pending" } }, orderBy: [{ decidedAt: "desc" }, { id: "desc" }], take: 50, select }),
  ]);
  const userIds = [...new Set([...pending, ...recent].map((c) => c.userId))];
  const counts = await db.compensation.groupBy({ by: ["userId", "status"], where: { userId: { in: userIds } }, _count: { _all: true } });
  const history = (userId: number) => {
    const h = { approved: 0, declined: 0, pending: 0 };
    for (const c of counts) if (c.userId === userId) h[c.status] = c._count._all;
    return h;
  };
  const toRow = (c: (typeof pending)[number]): CompensationRow => ({
    id: c.id,
    status: c.status,
    amountSen: c.amountSen,
    hours: c.hours,
    hourlyRateSen: c.hourlyRateSen,
    createdAt: c.createdAt,
    decidedAt: c.decidedAt,
    declineReason: c.declineReason,
    reporter: c.user,
    report: {
      id: c.report.id,
      slotLabel: c.report.slotLabel,
      carparkName: c.report.reservation.carpark.name,
      offenderPlate: c.report.offenderPlate,
      decisionReason: c.report.decisionReason,
    },
    reporterHistory: history(c.userId),
  });
  return { pending: pending.map(toRow), recent: recent.map(toRow) };
}

export async function countPendingCompensation(actor: Actor): Promise<number> {
  assertRole(actor, "admin");
  return db.compensation.count({ where: { status: "pending" } });
}
