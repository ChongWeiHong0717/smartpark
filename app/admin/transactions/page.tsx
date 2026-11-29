import { Suspense } from "react";
import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { Amount, CREDIT_KIND_LABEL } from "@/components/booking";
import { Card, PageSkeleton } from "@/components/ui";
import { requirePageRole } from "@/lib/auth/dal";
import { formatKL } from "@/lib/time";
import { listLedger } from "@/services/credits";

export const metadata: Metadata = { title: "Transactions · SmartPark" };

export default function TransactionsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Transactions />
    </Suspense>
  );
}

async function Transactions() {
  const user = await requirePageRole("admin");
  const rows = await listLedger(user);
  return (
    <AppShell user={user} title="Credit transactions" wide>
      <Card>
        {rows.length === 0 ? (
          <p className="text-slate-600">No transactions yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Time</th>
                  <th className="py-2 pr-3">Customer</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Details</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((e) => (
                  <tr key={e.id}>
                    <td className="py-2 pr-3 whitespace-nowrap">{formatKL(e.createdAt)}</td>
                    <td className="py-2 pr-3">
                      {e.user.name} <span className="text-slate-500">{e.user.email}</span>
                    </td>
                    <td className="py-2 pr-3">{CREDIT_KIND_LABEL[e.kind]}</td>
                    <td className="py-2 pr-3 text-slate-600">{e.note}</td>
                    <td className="py-2 text-right">
                      <Amount sen={e.amountSen} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </AppShell>
  );
}
