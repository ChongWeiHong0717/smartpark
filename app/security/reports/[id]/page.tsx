import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ActionButton } from "@/components/action-button";
import { AppShell } from "@/components/app-shell";
import { Camera, Car, Gavel } from "lucide-react";
import { BackLink, Card, PageSkeleton, Plate } from "@/components/ui";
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
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-medium text-fg">{children}</dd>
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
    <AppShell user={user} title={`Report #${r.id}`} subtitle={<BackLink href="/security/reports">All reports</BackLink>}>
      <Card>
        <div className="mb-4 flex items-center gap-4">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-warning-soft font-mono text-lg font-bold text-warning">
            {r.slotLabel}
          </span>
          <p className="min-w-0 flex-1 text-lg font-semibold text-fg">{r.carparkName}</p>
          <ReportStatusBadge status={r.status} />
        </div>
        <dl className="divide-y divide-line text-sm">
          <Row label="Reported">{formatKL(r.submittedAt)}</Row>
          <Row label="Received by server">{formatKL(r.createdAt)}</Row>
          <Row label="Reporter">
            {r.reporter.name} · <Plate>{r.reporterPlate}</Plate>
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
        {r.description ? <blockquote className="mt-4 rounded-xl border-l-4 border-accent/40 bg-surface-2/60 px-4 py-2.5 text-sm text-fg italic">“{r.description}”</blockquote> : null}
      </Card>

      <Card title="Photos" icon={Camera}>
        <PhotoGrid photoIds={r.photos.map((p) => p.id)} label={`Report #${r.id}`} />
        <p className="mt-2 text-xs text-subtle">Uploaded {r.photos[0] ? formatKL(r.photos[0].uploadedAt) : "—"} (server time).</p>
      </Card>

      {open && r.parkedOnSlot.length > 0 ? (
        <Card title="Checked in on this slot" icon={Car}>
          <ul className="flex flex-col gap-2 text-sm">
            {r.parkedOnSlot.map((p) => (
              <li key={p.reservationId}>
                <Plate>{p.plateNumber}</Plate> · booking #{p.reservationId}, booked until {formatKLTime(p.endAt)}
                {p.endAt.getTime() < r.submittedAt.getTime() ? <span className="text-warning"> · overstaying</span> : null}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {open ? (
        <Card title="Decision" icon={Gavel}>
          <div className="flex flex-col gap-4">
            {r.status === "submitted" ? (
              <ActionButton action={startReviewAction} fields={{ reportId: r.id }} label="Start review" pendingLabel="Starting…" tone="secondary" />
            ) : null}
            <DecisionForm reportId={r.id} suggestedPlate={r.parkedOnSlot[0]?.plateNumber ?? ""} />
          </div>
        </Card>
      ) : (
        <Card title="Decision" icon={Gavel}>
          <dl className="divide-y divide-line text-sm">
            <Row label="Decided">{r.decidedAt ? formatKL(r.decidedAt) : "—"}</Row>
            <Row label="Vehicle on site">{yesNo(r.vehicleOnSite)}</Row>
            <Row label="Photos clear">{yesNo(r.photosClear)}</Row>
            {r.offenderPlate ? (
              <Row label="Offending plate">
                <Plate>{r.offenderPlate}</Plate>
              </Row>
            ) : null}
            <Row label="Reason">{r.decisionReason ?? "—"}</Row>
          </dl>
          {r.investigationNotes ? <p className="mt-3 text-sm whitespace-pre-wrap text-fg">{r.investigationNotes}</p> : null}
          {r.penalty ? (
            <div className="mt-4 flex flex-col gap-2 rounded-xl border border-line bg-surface-2/50 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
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
            <p className="mt-3 text-sm text-fg">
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
                  <Link href="/admin/compensation" className="text-accent-text hover:underline">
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
