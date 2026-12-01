import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ActionButton } from "@/components/action-button";
import { AppShell } from "@/components/app-shell";
import { Card, PageSkeleton } from "@/components/ui";
import { PhotoGrid, ReportStatusBadge } from "@/components/violations";
import { requirePageRole } from "@/lib/auth/dal";
import { formatRM } from "@/lib/money";
import { formatKL, formatKLTime } from "@/lib/time";
import { PENALTY_REASON_LABEL } from "@/lib/violations/status";
import { getReportForStaff } from "@/services/violations";
import { penaltyPaidAtOfficeAction, startReviewAction } from "../../actions";
import { DecisionForm } from "./decision-form";

export const metadata: Metadata = { title: "Violation report · SmartPark" };

export default function ReportPage({ params }: PageProps<"/security/reports/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Report params={params} />
    </Suspense>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3 py-1.5">
      <dt className="text-slate-600">{label}</dt>
      <dd className="text-right font-medium text-slate-900">{children}</dd>
    </div>
  );
}

const yesNo = (v: boolean | null) => (v === null ? "—" : v ? "Yes" : "No");

async function Report({ params }: { params: PageProps<"/security/reports/[id]">["params"] }) {
  const user = await requirePageRole("security", "admin");
  const { id } = await params;
  const r = await getReportForStaff(user, id);
  if (!r) notFound();
  const open = r.status === "submitted" || r.status === "under_review";

  return (
    <AppShell user={user} title={`Report #${r.id}`}>
      <p className="-mt-4 text-sm text-slate-600">
        <Link href="/security/reports" className="text-blue-700 hover:underline">
          ← All reports
        </Link>
      </p>

      <Card>
        <div className="mb-3 flex items-center justify-between">
          <p className="text-lg font-semibold text-slate-900">
            {r.carparkName} · slot {r.slotLabel}
          </p>
          <ReportStatusBadge status={r.status} />
        </div>
        <dl className="divide-y divide-slate-100 text-sm">
          <Row label="Reported">{formatKL(r.submittedAt)}</Row>
          <Row label="Received by server">{formatKL(r.createdAt)}</Row>
          <Row label="Reporter">
            {r.reporter.name} · <span className="font-mono">{r.reporterPlate}</span>
          </Row>
          <Row label="Reporter's booking">
            #{r.reservationId} · {formatKL(r.reservationStart)} – {formatKLTime(r.reservationEnd)}
          </Row>
          <Row label="Outcome for reporter">
            {r.outcome === "moved" ? `Moved to slot ${r.movedToSlotLabel}` : "Cancelled and refunded (no free slot)"}
          </Row>
          {open ? <Row label="Slot held as occupied until">{formatKLTime(r.slotBlockedUntil)}</Row> : null}
          {r.reviewer ? (
            <Row label="Reviewer">
              {r.reviewer.name}
              {r.reviewStartedAt ? ` · since ${formatKL(r.reviewStartedAt)}` : ""}
            </Row>
          ) : null}
        </dl>
        {r.description ? <p className="mt-3 text-sm text-slate-700">“{r.description}”</p> : null}
      </Card>

      <Card title="Photos">
        <PhotoGrid photoIds={r.photos.map((p) => p.id)} label={`Report #${r.id}`} />
        <p className="mt-2 text-xs text-slate-500">Uploaded {r.photos[0] ? formatKL(r.photos[0].uploadedAt) : "—"} (server time).</p>
      </Card>

      {open && r.parkedOnSlot.length > 0 ? (
        <Card title="Checked in on this slot">
          <ul className="text-sm">
            {r.parkedOnSlot.map((p) => (
              <li key={p.reservationId}>
                <span className="font-mono">{p.plateNumber}</span> · booking #{p.reservationId}, booked until {formatKLTime(p.endAt)}
                {p.endAt.getTime() < r.submittedAt.getTime() ? <span className="text-amber-700"> · overstaying</span> : null}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {open ? (
        <Card title="Decision">
          <div className="flex flex-col gap-4">
            {r.status === "submitted" ? (
              <ActionButton action={startReviewAction} fields={{ reportId: r.id }} label="Start review" pendingLabel="Starting…" tone="secondary" />
            ) : null}
            <DecisionForm reportId={r.id} suggestedPlate={r.parkedOnSlot[0]?.plateNumber ?? ""} />
          </div>
        </Card>
      ) : (
        <Card title="Decision">
          <dl className="divide-y divide-slate-100 text-sm">
            <Row label="Decided">{r.decidedAt ? formatKL(r.decidedAt) : "—"}</Row>
            <Row label="Vehicle on site">{yesNo(r.vehicleOnSite)}</Row>
            <Row label="Photos clear">{yesNo(r.photosClear)}</Row>
            {r.offenderPlate ? (
              <Row label="Offending plate">
                <span className="font-mono">{r.offenderPlate}</span>
              </Row>
            ) : null}
            <Row label="Reason">{r.decisionReason ?? "—"}</Row>
          </dl>
          {r.investigationNotes ? <p className="mt-3 text-sm whitespace-pre-wrap text-slate-700">{r.investigationNotes}</p> : null}
          {r.penalty ? (
            <div className="mt-4 flex flex-col gap-2 rounded-lg border border-slate-200 p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
              <p>
                {PENALTY_REASON_LABEL[r.penalty.reason]} fine {formatRM(r.penalty.amountSen)}
                {r.penalty.registered ? "" : " (unregistered plate, recorded only)"} ·{" "}
                {r.penalty.settledAt ? `paid ${formatKL(r.penalty.settledAt)}` : "unpaid"}
              </p>
              {!r.penalty.settledAt ? (
                <ActionButton
                  action={penaltyPaidAtOfficeAction}
                  fields={{ penaltyId: r.penalty.id }}
                  label="Paid at office"
                  pendingLabel="Recording…"
                  tone="secondary"
                />
              ) : null}
            </div>
          ) : null}
          {r.compensation ? (
            <p className="mt-3 text-sm text-slate-700">
              Reporter compensation {formatRM(r.compensation.amountSen)}:{" "}
              {r.compensation.status === "pending"
                ? "waiting for an administrator's approval"
                : r.compensation.status === "approved"
                  ? "approved and credited"
                  : `declined${r.compensation.declineReason ? ` (${r.compensation.declineReason})` : ""}`}
              {user.role === "admin" && r.compensation.status === "pending" ? (
                <>
                  {" "}
                  ·{" "}
                  <Link href="/admin/compensation" className="text-blue-700 hover:underline">
                    Review
                  </Link>
                </>
              ) : null}
            </p>
          ) : null}
        </Card>
      )}
    </AppShell>
  );
}
