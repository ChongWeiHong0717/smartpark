import { Suspense } from "react";
import type { Metadata } from "next";
import { ActionButton } from "@/components/action-button";
import { AppShell } from "@/components/app-shell";
import { Card, PageSkeleton } from "@/components/ui";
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
    <AppShell user={user} title="Blocked customers">
      <p className="-mt-2 text-sm text-slate-600">
        Customers with an unpaid fine cannot check out or book; an unpaid overstay charge blocks new bookings. Record a payment
        made at the security office to unblock them.
      </p>
      {customers.length === 0 ? (
        <Card>
          <p className="text-slate-600">Nobody is blocked.</p>
        </Card>
      ) : (
        customers.map((c) => (
          <Card key={c.id} title={`${c.name} · owes ${formatRM(c.totalOwedSen)}`}>
            <p className="-mt-3 mb-3 text-sm text-slate-600">{c.email}</p>
            <ul className="divide-y divide-slate-100">
              {c.unpaidPenalties.map((p) => (
                <li key={`p${p.id}`} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-medium text-slate-900">
                      {PENALTY_REASON_LABEL[p.reason]} fine · {formatRM(p.amountSen)}
                    </p>
                    <p className="text-sm text-slate-600">
                      <span className="font-mono">{p.plateNumber}</span> · {formatKL(p.issuedAt)}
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
                    <p className="font-medium text-slate-900">Unpaid overstay charge · {formatRM(o.amountSen)}</p>
                    <p className="text-sm text-slate-600">
                      <span className="font-mono">{o.plateNumber}</span> · booking #{o.reservationId}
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
