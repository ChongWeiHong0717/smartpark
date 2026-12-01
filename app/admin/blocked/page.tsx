import { Suspense } from "react";
import type { Metadata } from "next";
import { ActionButton } from "@/components/action-button";
import { Ban, CircleCheck } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Card, PageSkeleton, EmptyState, Plate, Badge } from "@/components/ui";
import { requirePageRole } from "@/lib/auth/dal";
import { formatRM } from "@/lib/money";
import { formatKL } from "@/lib/time";
import { PENALTY_REASON_LABEL } from "@/lib/violations/status";
import { listBlockedCustomers } from "@/services/penalties";
import { paidAtOfficeAction, penaltyPaidAtOfficeAction } from "@/app/security/actions";

export const metadata: Metadata = { title: "Blocked customers · SmartPark" };

export default function BlockedPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Blocked />
    </Suspense>
  );
}

async function Blocked() {
  const user = await requirePageRole("admin");
  const customers = await listBlockedCustomers(user);
  return (
    <AppShell
      user={user}
      title="Blocked customers"
      subtitle="An unpaid fine blocks check-out and booking; an unpaid overstay charge blocks new bookings. Record office payments to unblock."
    >
      {customers.length === 0 ? (
        <Card>
          <EmptyState icon={CircleCheck} title="Nobody is blocked" />
        </Card>
      ) : (
        customers.map((c) => (
          <Card
            key={c.id}
            title={c.name}
            description={c.email}
            icon={Ban}
            action={<Badge tone="danger">owes {formatRM(c.totalOwedSen)}</Badge>}
          >
            <ul className="divide-y divide-line">
              {c.unpaidPenalties.map((p) => (
                <li key={`p${p.id}`} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-medium text-fg">
                      {PENALTY_REASON_LABEL[p.reason]} fine · {formatRM(p.amountSen)}
                    </p>
                    <p className="text-sm text-muted">
                      <Plate>{p.plateNumber}</Plate> · {formatKL(p.issuedAt)}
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
              {c.unpaidOverstay.map((o) => (
                <li key={`o${o.reservationId}`} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-medium text-fg">Unpaid overstay charge · {formatRM(o.amountSen)}</p>
                    <p className="text-sm text-muted">
                      <Plate>{o.plateNumber}</Plate> · booking #{o.reservationId}
                    </p>
                  </div>
                  <ActionButton
                    action={paidAtOfficeAction}
                    fields={{ reservationId: o.reservationId }}
                    label="Paid at office"
                    pendingLabel="Recording…"
                    tone="secondary"
                  />
                </li>
              ))}
            </ul>
          </Card>
        ))
      )}
    </AppShell>
  );
}
