// Presentational pieces for violation reports and penalties.
import type { ViolationStatus } from "@/generated/prisma/enums";
import { formatRM } from "@/lib/money";
import { REPORT_STATUS_LABEL } from "@/lib/violations/status";

const REPORT_STYLE: Record<ViolationStatus, string> = {
  submitted: "bg-blue-100 text-blue-800",
  under_review: "bg-amber-100 text-amber-800",
  approved: "bg-green-100 text-green-800",
  rejected: "bg-slate-100 text-slate-600",
};

export function ReportStatusBadge({ status }: { status: ViolationStatus }) {
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${REPORT_STYLE[status]}`}>
      {REPORT_STATUS_LABEL[status]}
    </span>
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
    <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
      <p className="font-medium">Parking rules</p>
      <ul className="mt-1 list-disc pl-5">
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
        <a key={id} href={`/violations/photos/${id}`} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg border border-slate-200">
          {/* eslint-disable-next-line @next/next/no-img-element -- private, access-checked photos are not optimised */}
          <img src={`/violations/photos/${id}`} alt={`${label}, photo ${i + 1}`} className="aspect-square w-full object-cover" />
        </a>
      ))}
    </div>
  );
}
