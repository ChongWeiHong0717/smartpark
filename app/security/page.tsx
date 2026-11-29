import { Suspense } from "react";
import { ActionButton } from "@/components/action-button";
import { AppShell } from "@/components/app-shell";
import { Card, PageSkeleton } from "@/components/ui";
import { requirePageRole } from "@/lib/auth/dal";
import { formatRM } from "@/lib/money";
import { formatDuration, formatKL, formatKLTime } from "@/lib/time";
import { listOverstays, listUnsettled } from "@/services/reservations";
import { confirmLeftAction, paidAtOfficeAction } from "./actions";

export default function SecurityHomePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SecurityHome />
    </Suspense>
  );
}

async function SecurityHome() {
  const user = await requirePageRole("security");
  const [overstays, unsettled] = await Promise.all([listOverstays(user), listUnsettled(user)]);

  return (
    <AppShell user={user} title="Security dashboard">
      <Card title="Overstaying cars">
        {overstays.length === 0 ? (
          <p className="text-slate-600">No car is past its booking.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {overstays.map((r) => (
              <li key={r.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium text-slate-900">
                    <span className="font-mono">{r.plateNumber}</span> · {r.carparkName} slot {r.slotLabel}
                  </p>
                  <p className="text-sm text-slate-600">
                    Booked until {formatKLTime(r.endAt)} · {r.customer.name}
                  </p>
                  <p className="text-sm text-amber-800">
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
      <Card title="Unpaid overstay charges">
        {unsettled.length === 0 ? (
          <p className="text-slate-600">Nothing outstanding.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {unsettled.map((r) => (
              <li key={r.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium text-slate-900">
                    <span className="font-mono">{r.plateNumber}</span> · {formatRM(r.outstandingSen)}
                  </p>
                  <p className="text-sm text-slate-600">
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
      <Card title="Violation reports">
        <p className="text-slate-600">Reports to review will appear here.</p>
      </Card>
    </AppShell>
  );
}
