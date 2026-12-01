// Presentational pieces for violation reports and penalties.
import type { ViolationStatus } from "@/generated/prisma/enums";
import { formatRM } from "@/lib/money";
import { REPORT_STATUS_LABEL } from "@/lib/violations/status";
import { ShieldAlert } from "lucide-react";
import { Badge, type BadgeTone } from "./ui";

const REPORT_TONE: Record<ViolationStatus, BadgeTone> = {
  submitted: "accent",
  under_review: "warning",
  approved: "success",
  rejected: "neutral",
};

export function ReportStatusBadge({ status }: { status: ViolationStatus }) {
  return (
    <Badge tone={REPORT_TONE[status]} dot>
      {REPORT_STATUS_LABEL[status]}
    </Badge>
  );
}

/** The fines notice shown to customers when booking and on their booking page. */
export function PenaltyNotice({
  wrongSlotPenaltySen,
  overstayPenaltySen,
  overstayRatePercent,
}: {
  wrongSlotPenaltySen: number;
  overstayPenaltySen: number;
  overstayRatePercent: number;
}) {
  return (
    <div className="rounded-xl border border-warning/25 bg-warning-soft px-4 py-3 text-sm text-fg">
      <p className="flex items-center gap-2 font-semibold text-warning">
        <ShieldAlert className="size-4" aria-hidden />
        Parking rules
      </p>
      <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-muted marker:text-warning">
        {wrongSlotPenaltySen > 0 ? (
          <li>Park only in your assigned slot. A car found in another customer&apos;s slot is fined {formatRM(wrongSlotPenaltySen)}.</li>
        ) : null}
        <li>
          Leaving after your end time is charged at {overstayRatePercent}% of the hourly rate per started hour
          {overstayPenaltySen > 0 ? `, plus an overstay fine of ${formatRM(overstayPenaltySen)}` : ""}.
        </li>
        <li>An unpaid fine blocks check-out and new bookings until you pay it here or at the security office.</li>
      </ul>
    </div>
  );
}

/** Thumbnails that open the full photo. Photos come from the access-checked route. */
export function PhotoGrid({ photoIds, label }: { photoIds: number[]; label: string }) {
  if (photoIds.length === 0) return null;
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {photoIds.map((id, i) => (
        <a key={id} href={`/violations/photos/${id}`} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl border border-line transition hover:opacity-90 hover:ring-2 hover:ring-accent/40">
          {/* eslint-disable-next-line @next/next/no-img-element -- private, access-checked photos are not optimised */}
          <img src={`/violations/photos/${id}`} alt={`${label}, photo ${i + 1}`} className="aspect-square w-full object-cover" />
        </a>
      ))}
    </div>
  );
}
