import { Suspense } from "react";
import { ActionButton } from "@/components/action-button";
import { AppShell } from "@/components/app-shell";
import { CreditCard, Gavel, ShieldAlert, Timer } from "lucide-react";
import { Card, EmptyState, PageSkeleton, Plate, Stat, TextLink } from "@/components/ui";
import { requirePageRole } from "@/lib/auth/dal";
import { formatRM } from "@/lib/money";
import { formatDuration, formatKL, formatKLTime } from "@/lib/time";
import { PENALTY_REASON_LABEL } from "@/lib/violations/status";
import { listUnpaidPenalties } from "@/services/penalties";
import { listOverstays, listUnsettled } from "@/services/reservations";
import { listOpenReports } from "@/services/violations";
import { confirmLeftAction, paidAtOfficeAction, penaltyPaidAtOfficeAction } from "./actions";
import { ReportList } from "./reports/report-list";

export default function SecurityHomePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SecurityHome />
    </Suspense>
  );
}

async function SecurityHome() {
  const user = await requirePageRole("security");
  const [overstays, unsettled, reports, fines] = await Promise.all([
    listOverstays(user),
    listUnsettled(user),
    listOpenReports(user),
    listUnpaidPenalties(user),
  ]);

  return (
    <AppShell user={user} title="Security dashboard" subtitle="Reports to review, cars past their time and payments to collect." wide>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Open reports" value={reports.length} icon={ShieldAlert} tone={reports.length ? "warning" : "neutral"} />
        <Stat label="Overstaying cars" value={overstays.length} icon={Timer} tone={overstays.length ? "danger" : "neutral"} />
        <Stat label="Unpaid charges" value={unsettled.length} icon={CreditCard} tone={unsettled.length ? "warning" : "neutral"} />
        <Stat label="Unpaid fines" value={fines.length} icon={Gavel} tone={fines.length ? "warning" : "neutral"} />
      </div>
      <Card
        title="Violation reports to review"
        icon={ShieldAlert}
        action={<TextLink href="/security/reports" className="text-sm">All reports</TextLink>}
      >
        <ReportList reports={reports} empty="No open reports." />
      </Card>
      <Card title="Overstaying cars" icon={Timer}>
        {overstays.length === 0 ? (
          <EmptyState title="No car is past its booking" />
        ) : (
          <ul className="divide-y divide-line">
            {overstays.map((r) => (
              <li key={r.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium text-fg">
                    <Plate>{r.plateNumber}</Plate> · {r.carparkName} slot {r.slotLabel}
                  </p>
                  <p className="text-sm text-muted">
                    Booked until {formatKLTime(r.endAt)} · {r.customer.name}
                  </p>
                  <p className="text-sm text-warning">
                    {formatDuration(r.overMinutes)} over · overstay so far {formatRM(r.overstaySoFarSen)}
                    {r.overstayFlaggedAt ? ` · flagged at ${formatKLTime(r.overstayFlaggedAt)}` : ""}
                  </p>
                </div>
                <ActionButton
                  action={confirmLeftAction}
                  fields={{ reservationId: r.id }}
                  label="Confirm vehicle left"
                  pendingLabel="Closing…"
                  tone="secondary"
                  confirm={`Confirm ${r.plateNumber} has left? The overstay is charged up to now.`}
                />
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Unpaid overstay charges" icon={CreditCard}>
        {unsettled.length === 0 ? (
          <EmptyState title="Nothing outstanding" />
        ) : (
          <ul className="divide-y divide-line">
            {unsettled.map((r) => (
              <li key={r.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium text-fg">
                    <Plate>{r.plateNumber}</Plate> · {formatRM(r.outstandingSen)}
                  </p>
                  <p className="text-sm text-muted">
                    {r.customer.name} · {r.carparkName} slot {r.slotLabel} · {formatKL(r.endAt)}
                  </p>
                </div>
                <ActionButton
                  action={paidAtOfficeAction}
                  fields={{ reservationId: r.id }}
                  label="Paid at office"
                  pendingLabel="Recording…"
                  tone="secondary"
                />
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Unpaid fines" icon={Gavel}>
        {fines.length === 0 ? (
          <EmptyState title="No unpaid fines" />
        ) : (
          <ul className="divide-y divide-line">
            {fines.map((p) => (
              <li key={p.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium text-fg">
                    <Plate>{p.plateNumber}</Plate> · {formatRM(p.amountSen)}
                  </p>
                  <p className="text-sm text-muted">
                    {PENALTY_REASON_LABEL[p.reason]} · {p.customer ? p.customer.name : "Unregistered vehicle"} · {formatKL(p.issuedAt)}
                  </p>
                </div>
                <ActionButton
                  action={penaltyPaidAtOfficeAction}
                  fields={{ penaltyId: p.id }}
                  label="Paid at office"
                  pendingLabel="Recording…"
                  tone="secondary"
                />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </AppShell>
  );
}
