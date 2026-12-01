import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ActionButton } from "@/components/action-button";
import { ArrowLeft, CreditCard, Footprints, Gavel, History, Navigation, ShieldAlert, Zap } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { StatusBadge } from "@/components/booking";
import { CarparkMapSvg, MapLegend } from "@/components/map/map-svg";
import { Alert, Card, PageSkeleton, Plate } from "@/components/ui";
import { requirePageRole } from "@/lib/auth/dal";
import { formatRM } from "@/lib/money";
import { formatDuration, formatKL, formatKLTime } from "@/lib/time";
import { PenaltyNotice, PhotoGrid, ReportStatusBadge } from "@/components/violations";
import { ACCESS_LABEL } from "@/lib/map/walk";
import { MAX_PHOTOS } from "@/lib/violations/photos";
import { listMyPenalties } from "@/services/penalties";
import { getMyReservation } from "@/services/reservations";
import { getSettings } from "@/services/settings";
import { getMyReport } from "@/services/violations";
import { PenaltyList } from "../../penalty-list";
import { cancelAction, checkInAction, checkOutAction, payAtGateAction } from "../actions";
import { ReportForm } from "./report-form";

export const metadata: Metadata = { title: "Booking · SmartPark" };

export default function ReservationPage({ params, searchParams }: PageProps<"/customer/reservations/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Reservation params={params} searchParams={searchParams} />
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

async function Reservation({
  params,
  searchParams,
}: {
  params: PageProps<"/customer/reservations/[id]">["params"];
  searchParams: PageProps<"/customer/reservations/[id]">["searchParams"];
}) {
  const user = await requirePageRole("customer");
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const r = await getMyReservation(user, id);
  if (!r) notFound();
  const [report, penalties, settings] = await Promise.all([getMyReport(user, r.id), listMyPenalties(user), getSettings()]);
  const unpaid = penalties.filter((p) => !p.settledAt);
  const minutes = Math.round((r.endAt.getTime() - r.startAt.getTime()) / 60_000);
  const fields = { reservationId: r.id };
  const showRoute = r.status === "booked" || r.status === "checked_in";

  return (
    <AppShell
      user={user}
      title={`Slot ${r.slotLabel}`}
      subtitle={
        <Link href="/customer/reservations" className="inline-flex items-center gap-1 text-accent-text hover:underline">
          <ArrowLeft className="size-3.5" aria-hidden /> My bookings
        </Link>
      }
    >
      {query.booked ? <Alert tone="success">Booked! {formatRM(r.feeSen)} was paid from your credits.</Alert> : null}

      {r.status === "checked_in" && r.now.getTime() > r.endAt.getTime() ? (
        <Alert>
          You are past your end time ({formatKLTime(r.endAt)}). Overstay so far: {formatRM(r.overstaySoFarSen)}, charged from your
          credits when you check out.
        </Alert>
      ) : null}
      {r.status === "no_show" ? (
        <Alert>
          Marked as a no-show: you did not check in within {r.settings.gracePeriodMinutes} minutes of the start. The slot was
          released and the fee is not refunded.
        </Alert>
      ) : null}

      <Card>
        <div className="mb-4 flex items-center gap-4">
          <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-500 font-mono text-xl font-bold text-white shadow-sm">
            {r.slotLabel}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-semibold text-fg">{r.carparkName}</p>
            <p className="text-sm text-muted">
              {formatKL(r.startAt)} – {formatKLTime(r.endAt)}
            </p>
          </div>
          <StatusBadge status={r.status} />
        </div>
        <dl className="divide-y divide-line text-sm">
          <Row label="When">
            {formatKL(r.startAt)} – {formatKLTime(r.endAt)}
          </Row>
          <Row label="Duration">{formatDuration(minutes)}</Row>
          <Row label="Vehicle">
            <Plate>{r.plateNumber}</Plate>
          </Row>
          <Row label="Fee paid">{formatRM(r.feeSen)}</Row>
          {r.checkedInAt ? <Row label="Checked in">{formatKL(r.checkedInAt)}</Row> : null}
          {r.checkedOutAt ? <Row label="Checked out">{formatKL(r.checkedOutAt)}</Row> : null}
          {r.overstayFeeSen > 0 ? (
            <>
              <Row label="Overstay">{formatRM(r.overstayFeeSen)}</Row>
              <Row label="From credits">{formatRM(r.overstayFromCreditsSen)}</Row>
              {r.outstandingSen > 0 ? (
                <Row label={r.outstandingSettledAt ? "Paid" : "Still to pay"}>
                  <span className={r.outstandingSettledAt ? "" : "text-danger"}>{formatRM(r.outstandingSen)}</span>
                  {r.outstandingSettledAt ? (
                    <span className="block text-xs font-normal text-subtle">
                      {r.settledVia === "gate_card" ? "Card at exit gate" : "Security office"} · {formatKL(r.outstandingSettledAt)}
                    </span>
                  ) : null}
                </Row>
              ) : null}
            </>
          ) : null}
        </dl>
      </Card>

      {unpaid.length > 0 && (r.status === "booked" || r.status === "checked_in") ? (
        <Card
          title="Unpaid fine"
          icon={Gavel}
          description="You cannot check out or make new bookings until this is paid, here or at the security office."
        >
          <PenaltyList penalties={unpaid} />
        </Card>
      ) : null}

      {r.actions.payOutstanding ? (
        <Card title="Overstay payment" icon={CreditCard}>
          <p className="mb-3 text-sm text-muted">
            Your credits did not cover the overstay. Pay {formatRM(r.outstandingSen)} by card at the exit gate, or at the security office.
          </p>
          <ActionButton action={payAtGateAction} fields={fields} label={`Pay ${formatRM(r.outstandingSen)} at the gate (simulated)`} pendingLabel="Paying…" />
        </Card>
      ) : null}

      {r.status === "booked" || r.status === "checked_in" ? (
        <Card title="Actions" icon={Zap}>
          <div className="flex flex-col gap-3">
            {r.actions.checkIn === "open" ? (
              <ActionButton action={checkInAction} fields={fields} label="Check in" pendingLabel="Checking in…" />
            ) : r.actions.checkIn === "early" ? (
              <p className="text-sm text-muted">
                Check-in opens {r.settings.earlyCheckInMinutes} minutes before your start time.
              </p>
            ) : r.actions.checkIn === "late" ? (
              <p className="text-sm text-warning">The check-in period has ended.</p>
            ) : null}
            {r.actions.checkOut ? (
              <>
                <ActionButton action={checkOutAction} fields={fields} label="Check out" pendingLabel="Checking out…" />
                <p className="text-xs text-subtle">
                  Leaving after {formatKLTime(r.endAt)} is charged at {r.settings.overstayRatePercent}% of the hourly rate per started hour, from your credits.
                </p>
              </>
            ) : null}
            {r.actions.cancel ? (
              <ActionButton
                action={cancelAction}
                fields={fields}
                label="Cancel and refund to credits"
                pendingLabel="Cancelling…"
                tone="danger"
                confirm="Cancel this booking? The fee goes back to your credits."
              />
            ) : r.status === "booked" ? (
              <p className="text-xs text-subtle">
                Cancelling is only possible up to {formatDuration(r.settings.cancelCutoffMinutes)} before the start.
              </p>
            ) : null}
          </div>
        </Card>
      ) : null}

      {report ? (
        <Card title="Occupied slot report" icon={ShieldAlert}>
          <div className="flex flex-col gap-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <p className="text-fg">
                Reported slot {report.slotLabel} on {formatKL(report.submittedAt)}.{" "}
                {report.outcome === "moved"
                  ? `You were moved to slot ${report.movedToSlotLabel} at no charge.`
                  : "No other slot was free, so the booking was cancelled and the fee refunded."}
              </p>
              <ReportStatusBadge status={report.status} />
            </div>
            {report.description ? <p className="text-muted">“{report.description}”</p> : null}
            {report.decisionReason ? (
              <p className="text-fg">
                Security&apos;s decision: {report.decisionReason}
                {report.decidedAt ? ` (${formatKL(report.decidedAt)})` : ""}
              </p>
            ) : null}
            {report.compensation?.status === "approved" ? (
              <Alert tone="success">{formatRM(report.compensation.amountSen)} compensation was added to your credits.</Alert>
            ) : report.compensation?.status === "pending" ? (
              <Alert tone="info">
                Compensation of {formatRM(report.compensation.amountSen)} is waiting for an administrator&apos;s approval.
              </Alert>
            ) : report.compensation?.status === "declined" ? (
              <p className="text-fg">
                Compensation was declined{report.compensation.declineReason ? `: ${report.compensation.declineReason}` : "."}
              </p>
            ) : null}
            <PhotoGrid photoIds={report.photoIds} label={`Report on slot ${report.slotLabel}`} />
          </div>
        </Card>
      ) : r.actions.report ? (
        <Card title="Slot occupied?" icon={ShieldAlert} description="Someone parked in your slot? Report it with photos.">
          <ReportForm reservationId={r.id} slotLabel={r.slotLabel} maxPhotos={MAX_PHOTOS} />
        </Card>
      ) : null}

      {r.status === "booked" || r.status === "checked_in" ? (
        <PenaltyNotice
          wrongSlotPenaltySen={settings.wrongSlotPenaltySen}
          overstayPenaltySen={settings.overstayPenaltySen}
          overstayRatePercent={settings.overstayRatePercent}
        />
      ) : null}

      {showRoute && r.layout ? (
        <Card title="Route to your slot" icon={Navigation}>
          <div className="flex flex-col gap-3">
            {r.route ? (
              <p className="text-sm text-muted">
                From the entry gate to {r.slotLabel}: {r.route.length - 1} steps.
              </p>
            ) : (
              <p className="text-sm text-warning">No route is available to this slot. Please ask security.</p>
            )}
            {r.walk ? (
              <p className="flex items-start gap-2 rounded-xl border border-info/20 bg-info-soft px-3.5 py-2.5 text-sm text-fg">
                <Footprints className="mt-0.5 size-4 shrink-0 text-info" aria-hidden />
                <span>
                Nearest way into the building: the <strong>{ACCESS_LABEL[r.walk.access.kind]}</strong>, about{" "}
                {r.walk.distance} {r.walk.distance === 1 ? "step" : "steps"} on foot from {r.slotLabel} (dashed line).
                </span>
              </p>
            ) : null}
            <CarparkMapSvg
              layout={r.layout}
              title={`Route to slot ${r.slotLabel} in ${r.carparkName}${r.walk ? `, and the walk to the nearest ${ACCESS_LABEL[r.walk.access.kind]}` : ""}`}
              route={r.route}
              walkPath={r.walk?.path}
              selectedKey={r.slotKey}
              idPrefix="booking"
            />
            <MapLegend showRoute showWalk={r.walk !== null} />
          </div>
        </Card>
      ) : null}

      <Card title="History" icon={History}>
        <ol className="relative ml-1.5 flex flex-col gap-4 border-l border-line pl-5 text-sm">
          {r.events.map((e) => (
            <li key={e.id} className="relative">
              <span className="absolute top-1.5 -left-[25px] size-2.5 rounded-full border-2 border-surface bg-accent" aria-hidden />
              <p className="text-fg">{e.note}</p>
              <p className="text-xs text-subtle">{formatKL(e.createdAt)}</p>
            </li>
          ))}
        </ol>
      </Card>
    </AppShell>
  );
}
