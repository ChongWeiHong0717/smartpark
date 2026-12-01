import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import * as z from "zod";
import type { CompensationStatus, PenaltyReason, ReportOutcome, ViolationStatus } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { formatRM } from "@/lib/money";
import { isValidPlate, normalizePlate } from "@/lib/plates";
import { fail, isUniqueViolation, ok, type ServiceResult } from "@/lib/result";
import { assertRole, type Actor } from "@/lib/roles";
import { idSchema } from "@/lib/validation/auth";
import { checkPhotos, isSafePhotoName, photoDir, type PhotoUpload } from "@/lib/violations/photos";
import { canApprove, canReportTransition, OPEN_REPORT_STATUSES, VIOLATION_STATUSES } from "@/lib/violations/status";
import { appNow } from "@/services/clock";
import { lockUser } from "@/services/credits";
import { notify } from "@/services/notifications";
import { ensureOverstayPenalty } from "@/services/penalties";
import { lockReservation, relocateFromOccupiedSlot, RESERVATION_NOT_FOUND, TX_OPTIONS } from "@/services/reservations";
import { getSettings } from "@/services/settings";

export const REPORT_NOT_FOUND = "Report not found.";
export const ALREADY_REPORTED = "This booking has already been reported.";
export const NOT_CHECKED_IN = "You can report your slot only while you are checked in.";
export const REPORT_DECIDED = "This report has already been decided.";
export const CANNOT_APPROVE =
  "The vehicle had left before security arrived and the photos do not clearly show the plate and slot. Reject the report instead.";

// ---------- customer: submit ----------

const submitSchema = z.object({
  reservationId: idSchema,
  description: z
    .string()
    .trim()
    .max(500, { error: "Keep the description under 500 characters." })
    .optional()
    .default(""),
});

export type SubmitReportResult =
  | { reportId: number; moved: true; slotLabel: string }
  | { reportId: number; moved: false; refundSen: number };

async function removeFiles(files: string[]): Promise<void> {
  await Promise.all(files.map((f) => unlink(f).catch(() => undefined)));
}

/**
 * Reports that the customer's assigned slot is occupied. In one transaction the booking is
 * moved to a free slot at no charge (buffer slots first), or cancelled with a full refund
 * when none is free, and the report is stored with its photos. One report per booking.
 */
export async function submitReport(
  actor: Actor,
  input: unknown,
  photos: PhotoUpload[],
  nowArg?: Date,
): Promise<ServiceResult<SubmitReportResult>> {
  const now = nowArg ?? (await appNow());
  assertRole(actor, "customer");
  const parsed = submitSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return fail(issue?.path[0] === "reservationId" ? RESERVATION_NOT_FOUND : (issue?.message ?? "Invalid report."), "description");
  }
  const { reservationId, description } = parsed.data;
  const checked = checkPhotos(photos);
  if (!checked.ok) return fail(checked.error, "photos");

  // Cheap checks before any file is written; repeated under the locks below.
  const current = await db.reservation.findFirst({
    where: { id: reservationId, userId: actor.id },
    select: { status: true, report: { select: { id: true } } },
  });
  if (!current) return fail(RESERVATION_NOT_FOUND);
  if (current.report) return fail(ALREADY_REPORTED);
  if (current.status !== "checked_in") return fail(NOT_CHECKED_IN);

  const dir = photoDir();
  await mkdir(dir, { recursive: true });
  const nonEmpty = photos.filter((p) => p.bytes.length > 0);
  const stored = nonEmpty.map((p, i) => {
    const type = checked.types[i]!;
    return { fileName: `${randomUUID()}.${type.ext}`, mimeType: type.mimeType, sizeBytes: p.bytes.length, bytes: p.bytes };
  });
  const paths = stored.map((s) => path.join(dir, s.fileName));
  let result: ServiceResult<SubmitReportResult>;
  try {
    await Promise.all(stored.map((s, i) => writeFile(paths[i]!, s.bytes, { flag: "wx" })));
    const settings = await getSettings();
    result = await db.$transaction(async (tx): Promise<ServiceResult<SubmitReportResult>> => {
      await lockUser(tx, actor.id);
      const res = await lockReservation(tx, reservationId);
      if (!res || res.userId !== actor.id) return fail(RESERVATION_NOT_FOUND);
      if (await tx.violationReport.count({ where: { reservationId } })) return fail(ALREADY_REPORTED);
      if (res.status !== "checked_in") return fail(NOT_CHECKED_IN);

      const relocation = await relocateFromOccupiedSlot(tx, res, actor.id, now, settings);
      const report = await tx.violationReport.create({
        data: {
          reservationId,
          reporterId: actor.id,
          slotId: res.slotId,
          slotLabel: res.slotLabel,
          slotBlockedUntil: res.endAt.getTime() > now.getTime() ? res.endAt : now,
          outcome: relocation.moved ? "moved" : "cancelled",
          movedToSlotLabel: relocation.moved ? relocation.slotLabel : null,
          description,
          status: "submitted",
          submittedAt: now,
          photos: { create: stored.map(({ fileName, mimeType, sizeBytes }) => ({ fileName, mimeType, sizeBytes })) },
        },
        select: { id: true },
      });
      return ok(
        relocation.moved
          ? { reportId: report.id, moved: true as const, slotLabel: relocation.slotLabel }
          : { reportId: report.id, moved: false as const, refundSen: relocation.refundSen },
      );
    }, TX_OPTIONS);
  } catch (error) {
    await removeFiles(paths);
    if (isUniqueViolation(error)) return fail(ALREADY_REPORTED);
    throw error;
  }
  if (!result.ok) await removeFiles(paths);
  return result;
}

// ---------- security: review and decide ----------

/** Security takes a report: Submitted -> Under review. */
export async function startReview(actor: Actor, reportId: unknown, nowArg?: Date): Promise<ServiceResult<null>> {
  const now = nowArg ?? (await appNow());
  assertRole(actor, "security", "admin");
  const id = idSchema.safeParse(reportId);
  if (!id.success) return fail(REPORT_NOT_FOUND);
  const { count } = await db.violationReport.updateMany({
    where: { id: id.data, status: "submitted" },
    data: { status: "under_review", reviewerId: actor.id, reviewStartedAt: now },
  });
  if (count === 1) return ok(null);
  return (await db.violationReport.count({ where: { id: id.data } })) ? fail("This report is already being reviewed or decided.") : fail(REPORT_NOT_FOUND);
}

const decisionSchema = z.object({
  reportId: idSchema,
  decision: z.enum(["approve", "reject"], { error: "Choose approve or reject." }),
  offenderPlate: z.string().optional().default(""),
  vehicleOnSite: z.boolean(),
  photosClear: z.boolean(),
  reason: z
    .string({ error: "Give a reason for the decision." })
    .trim()
    .min(1, { error: "Give a reason for the decision." })
    .max(255, { error: "Keep the reason under 255 characters." }),
  notes: z.string().trim().max(5000, { error: "Keep the notes under 5000 characters." }).optional().default(""),
});

export type DecisionResult = {
  status: "approved" | "rejected";
  penalty: { reason: PenaltyReason; amountSen: number; registered: boolean } | null;
  /** Compensation created for the reporter, waiting for an administrator's approval (0 when none). */
  compensationPendingSen: number;
};

/** Finds who the offending plate belongs to: the car parked under it now, else its only registered owner. */
async function findOffender(plate: string) {
  const parked = await db.reservation.findFirst({
    where: { plateNumber: plate, status: "checked_in" },
    orderBy: [{ checkedInAt: "desc" }, { id: "desc" }],
    select: { id: true, userId: true },
  });
  if (parked) return { userId: parked.userId, parkedReservationId: parked.id };
  const owners = await db.vehicle.findMany({ where: { plateNumber: plate }, distinct: ["userId"], select: { userId: true }, take: 2 });
  return { userId: owners.length === 1 ? owners[0]!.userId : null, parkedReservationId: null };
}

/**
 * Approves or rejects a report. Approval needs the vehicle on site or clear photos. It records
 * a penalty against the offending plate (an overstay penalty when the car is the overstaying
 * booking on that slot, otherwise a wrong-slot penalty) and gives the reporter compensation
 * credit that expires after the configured months, whether or not the penalty is ever paid.
 */
export async function decideReport(actor: Actor, input: unknown, nowArg?: Date): Promise<ServiceResult<DecisionResult>> {
  const now = nowArg ?? (await appNow());
  assertRole(actor, "security", "admin");
  const parsed = decisionSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    if (issue?.path[0] === "reportId") return fail(REPORT_NOT_FOUND);
    return fail(issue?.message ?? "Invalid decision.", issue?.path[0]?.toString());
  }
  const d = parsed.data;
  const plate = d.offenderPlate.trim() ? normalizePlate(d.offenderPlate) : "";
  if (plate && !isValidPlate(plate)) return fail("Enter a valid plate number.", "offenderPlate");
  if (d.decision === "approve") {
    if (!plate) return fail("Enter the plate of the car in the slot.", "offenderPlate");
    if (!canApprove(d.vehicleOnSite, d.photosClear)) return fail(CANNOT_APPROVE);
  }

  const report = await db.violationReport.findUnique({
    where: { id: d.reportId },
    select: { reporterId: true, reservation: { select: { plateNumber: true } } },
  });
  if (!report) return fail(REPORT_NOT_FOUND);
  if (plate && plate === report.reservation.plateNumber) {
    return fail("That is the reporter's own plate. Enter the plate of the car that took the slot.", "offenderPlate");
  }
  const offender = d.decision === "approve" ? await findOffender(plate) : { userId: null, parkedReservationId: null };
  const settings = await getSettings();

  return db.$transaction(async (tx): Promise<ServiceResult<DecisionResult>> => {
    // Users first, in id order, as every other credit change does; then the report.
    const userIds = [...new Set([report.reporterId, ...(offender.userId ? [offender.userId] : [])])].sort((a, b) => a - b);
    for (const uid of userIds) await lockUser(tx, uid);
    await tx.$queryRaw`SELECT id FROM ViolationReport WHERE id = ${d.reportId} FOR UPDATE`;
    const r = await tx.violationReport.findUniqueOrThrow({ where: { id: d.reportId } });
    const to = d.decision === "approve" ? "approved" : "rejected";
    if (!canReportTransition(r.status, to)) return fail(REPORT_DECIDED);

    let penalty: DecisionResult["penalty"] = null;
    let compensationPendingSen = 0;
    if (to === "approved") {
      const parked = offender.parkedReservationId ? await lockReservation(tx, offender.parkedReservationId) : null;
      const overstaying =
        parked !== null &&
        parked.status === "checked_in" &&
        parked.slotId !== null &&
        parked.slotId === r.slotId &&
        parked.endAt.getTime() < r.submittedAt.getTime();
      if (overstaying) {
        // The car in the slot is the previous booking that never left: an overstay, not a wrong slot.
        const p = await ensureOverstayPenalty(tx, parked, now, settings);
        if (p) {
          await tx.penalty.updateMany({ where: { id: p.id, violationReportId: null }, data: { violationReportId: r.id } });
          const row = await tx.penalty.findUniqueOrThrow({ where: { id: p.id }, select: { amountSen: true } });
          penalty = { reason: "overstay", amountSen: row.amountSen, registered: true };
        }
      } else if (settings.wrongSlotPenaltySen > 0) {
        await tx.penalty.create({
          data: {
            plateNumber: plate,
            userId: offender.userId,
            reason: "wrong_slot",
            amountSen: settings.wrongSlotPenaltySen,
            violationReportId: r.id,
            issuedAt: now,
          },
        });
        penalty = { reason: "wrong_slot", amountSen: settings.wrongSlotPenaltySen, registered: offender.userId !== null };
        if (offender.userId) {
          await notify(tx, offender.userId, {
            title: "Fine recorded",
            body: `A ${formatRM(settings.wrongSlotPenaltySen)} fine was recorded for ${plate}: the car was parked in another customer's slot (${r.slotLabel}). Check-out and new bookings are blocked until it is paid.`,
            link: "/customer/penalties",
          });
        }
      }

      // Compensation: the configured hours at the reporter's booking rate. It waits for an
      // administrator's approval (services/compensation.ts) before any credit is added.
      const reporterBooking = await tx.reservation.findUniqueOrThrow({
        where: { id: r.reservationId },
        select: { hourlyRateSen: true },
      });
      const amount = settings.compensationHours * reporterBooking.hourlyRateSen;
      if (amount > 0) {
        await tx.compensation.create({
          data: {
            reportId: r.id,
            userId: r.reporterId,
            hours: settings.compensationHours,
            hourlyRateSen: reporterBooking.hourlyRateSen,
            amountSen: amount,
            status: "pending",
            createdAt: now,
          },
        });
        compensationPendingSen = amount;
      }
      await notify(tx, r.reporterId, {
        title: "Report approved",
        body:
          amount > 0
            ? `Your report on slot ${r.slotLabel} was approved. Compensation of ${formatRM(amount)} is waiting for an administrator's approval; we will let you know.`
            : `Your report on slot ${r.slotLabel} was approved.`,
        link: `/customer/reservations/${r.reservationId}`,
      });
    } else {
      await notify(tx, r.reporterId, {
        title: "Report rejected",
        body: `Your report on slot ${r.slotLabel} was rejected: ${d.reason}`,
        link: `/customer/reservations/${r.reservationId}`,
      });
    }

    const { count } = await tx.violationReport.updateMany({
      where: { id: r.id, status: r.status },
      data: {
        status: to,
        decidedAt: now,
        reviewerId: actor.id,
        reviewStartedAt: r.reviewStartedAt ?? now,
        offenderPlate: plate || null,
        vehicleOnSite: d.vehicleOnSite,
        photosClear: d.photosClear,
        decisionReason: d.reason,
        investigationNotes: d.notes || null,
      },
    });
    if (count !== 1) throw new Error(`Report ${r.id} changed during the decision.`);
    return ok({ status: to, penalty, compensationPendingSen });
  }, TX_OPTIONS);
}

// ---------- reads ----------

export type MyReport = {
  id: number;
  status: ViolationStatus;
  slotLabel: string;
  outcome: ReportOutcome;
  movedToSlotLabel: string | null;
  description: string;
  submittedAt: Date;
  decidedAt: Date | null;
  decisionReason: string | null;
  photoIds: number[];
  compensation: { status: CompensationStatus; amountSen: number; declineReason: string | null } | null;
};

/** The customer's report on one of their bookings, without security's internal notes. */
export async function getMyReport(actor: Actor, reservationId: unknown): Promise<MyReport | null> {
  assertRole(actor, "customer");
  const id = idSchema.safeParse(reservationId);
  if (!id.success) return null;
  const r = await db.violationReport.findFirst({
    where: { reservationId: id.data, reporterId: actor.id },
    select: {
      id: true,
      status: true,
      slotLabel: true,
      outcome: true,
      movedToSlotLabel: true,
      description: true,
      submittedAt: true,
      decidedAt: true,
      decisionReason: true,
      reservationId: true,
      photos: { orderBy: { id: "asc" }, select: { id: true } },
      compensation: { select: { status: true, amountSen: true, declineReason: true } },
    },
  });
  if (!r) return null;
  let compensation = r.compensation;
  if (!compensation) {
    // Reports approved before compensation needed an administrator's approval were credited directly.
    const paid = await db.creditEntry.aggregate({
      where: { userId: actor.id, reservationId: r.reservationId, kind: "compensation" },
      _sum: { amountSen: true },
    });
    if (paid._sum.amountSen) compensation = { status: "approved", amountSen: paid._sum.amountSen, declineReason: null };
  }
  const { photos, reservationId: _rid, compensation: _c, ...rest } = r;
  void _rid;
  void _c;
  return { ...rest, photoIds: photos.map((p) => p.id), compensation };
}

export type StaffReportRow = {
  id: number;
  status: ViolationStatus;
  carparkName: string;
  slotLabel: string;
  outcome: ReportOutcome;
  movedToSlotLabel: string | null;
  submittedAt: Date;
  decidedAt: Date | null;
  reporter: { id: number; name: string };
  reporterPlate: string;
  offenderPlate: string | null;
  photoCount: number;
};

const staffRowSelect = {
  id: true,
  status: true,
  slotLabel: true,
  outcome: true,
  movedToSlotLabel: true,
  submittedAt: true,
  decidedAt: true,
  offenderPlate: true,
  reporter: { select: { id: true, name: true } },
  reservation: { select: { plateNumber: true, carpark: { select: { name: true } } } },
  _count: { select: { photos: true } },
} as const;

function toStaffRow(r: {
  id: number;
  status: ViolationStatus;
  slotLabel: string;
  outcome: ReportOutcome;
  movedToSlotLabel: string | null;
  submittedAt: Date;
  decidedAt: Date | null;
  offenderPlate: string | null;
  reporter: { id: number; name: string };
  reservation: { plateNumber: string; carpark: { name: string } };
  _count: { photos: number };
}): StaffReportRow {
  const { reservation, _count, ...rest } = r;
  return { ...rest, carparkName: reservation.carpark.name, reporterPlate: reservation.plateNumber, photoCount: _count.photos };
}

/** Reports still to be decided, oldest first. Security and admin. */
export async function listOpenReports(actor: Actor): Promise<StaffReportRow[]> {
  assertRole(actor, "security", "admin");
  const rows = await db.violationReport.findMany({
    where: { status: { in: [...OPEN_REPORT_STATUSES] } },
    orderBy: [{ submittedAt: "asc" }, { id: "asc" }],
    select: staffRowSelect,
  });
  return rows.map(toStaffRow);
}

const statusFilterSchema = z.enum(VIOLATION_STATUSES).optional();

/** All reports, newest first, optionally filtered by status. Security and admin. */
export async function listReports(actor: Actor, status?: unknown): Promise<StaffReportRow[]> {
  assertRole(actor, "security", "admin");
  const filter = statusFilterSchema.safeParse(status || undefined);
  const rows = await db.violationReport.findMany({
    where: filter.success && filter.data ? { status: filter.data } : {},
    orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
    take: 200,
    select: staffRowSelect,
  });
  return rows.map(toStaffRow);
}

export type StaffReportDetail = StaffReportRow & {
  description: string;
  reservationId: number;
  reservationStart: Date;
  reservationEnd: Date;
  reservationStatus: string;
  slotBlockedUntil: Date;
  createdAt: Date;
  reviewer: { id: number; name: string } | null;
  reviewStartedAt: Date | null;
  vehicleOnSite: boolean | null;
  photosClear: boolean | null;
  decisionReason: string | null;
  investigationNotes: string | null;
  photos: { id: number; uploadedAt: Date }[];
  penalty: { id: number; reason: PenaltyReason; amountSen: number; settledAt: Date | null; registered: boolean } | null;
  compensation: { id: number; status: CompensationStatus; amountSen: number; declineReason: string | null } | null;
  /** Cars checked in right now on the reported slot, to help identify the offender. */
  parkedOnSlot: { reservationId: number; plateNumber: string; endAt: Date }[];
};

export async function getReportForStaff(actor: Actor, reportId: unknown): Promise<StaffReportDetail | null> {
  assertRole(actor, "security", "admin");
  const id = idSchema.safeParse(reportId);
  if (!id.success) return null;
  const r = await db.violationReport.findUnique({
    where: { id: id.data },
    select: {
      ...staffRowSelect,
      description: true,
      reservationId: true,
      slotId: true,
      slotBlockedUntil: true,
      createdAt: true,
      reviewStartedAt: true,
      vehicleOnSite: true,
      photosClear: true,
      decisionReason: true,
      investigationNotes: true,
      reviewer: { select: { id: true, name: true } },
      photos: { orderBy: { id: "asc" }, select: { id: true, uploadedAt: true } },
      penalty: { select: { id: true, reason: true, amountSen: true, settledAt: true, userId: true } },
      compensation: { select: { id: true, status: true, amountSen: true, declineReason: true } },
      reservation: { select: { plateNumber: true, startAt: true, endAt: true, status: true, carpark: { select: { name: true } } } },
    },
  });
  if (!r) return null;
  const parked = r.slotId
    ? await db.reservation.findMany({
        where: { slotId: r.slotId, status: "checked_in", id: { not: r.reservationId } },
        select: { id: true, plateNumber: true, endAt: true },
      })
    : [];
  return {
    ...toStaffRow(r),
    description: r.description,
    reservationId: r.reservationId,
    reservationStart: r.reservation.startAt,
    reservationEnd: r.reservation.endAt,
    reservationStatus: r.reservation.status,
    slotBlockedUntil: r.slotBlockedUntil,
    createdAt: r.createdAt,
    reviewer: r.reviewer,
    reviewStartedAt: r.reviewStartedAt,
    vehicleOnSite: r.vehicleOnSite,
    photosClear: r.photosClear,
    decisionReason: r.decisionReason,
    investigationNotes: r.investigationNotes,
    photos: r.photos,
    penalty: r.penalty
      ? { id: r.penalty.id, reason: r.penalty.reason, amountSen: r.penalty.amountSen, settledAt: r.penalty.settledAt, registered: r.penalty.userId !== null }
      : null,
    compensation: r.compensation,
    parkedOnSlot: parked.map((p) => ({ reservationId: p.id, plateNumber: p.plateNumber, endAt: p.endAt })),
  };
}

/**
 * A violation photo the actor may see: security and admins see all; a customer only their own
 * report's photos. Returns null otherwise, so the route answers 404 either way.
 */
export async function getPhotoForViewer(actor: Actor, photoId: unknown): Promise<{ filePath: string; mimeType: string } | null> {
  assertRole(actor, "customer", "security", "admin");
  const id = idSchema.safeParse(photoId);
  if (!id.success) return null;
  const photo = await db.violationPhoto.findUnique({
    where: { id: id.data },
    select: { fileName: true, mimeType: true, report: { select: { reporterId: true } } },
  });
  if (!photo) return null;
  if (actor.role === "customer" && photo.report.reporterId !== actor.id) return null;
  if (!isSafePhotoName(photo.fileName)) return null;
  return { filePath: path.join(photoDir(), photo.fileName), mimeType: photo.mimeType };
}

/** Message for the customer after a report, shared by the action and tests. */
export function describeSubmitResult(r: SubmitReportResult): string {
  return r.moved
    ? `Report sent. You have been moved to slot ${r.slotLabel} at no charge; follow the new route.`
    : `Report sent. No other slot was free, so your booking was cancelled and ${formatRM(r.refundSen)} refunded to your credits.`;
}
