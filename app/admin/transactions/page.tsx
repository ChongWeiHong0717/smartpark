import { Suspense } from "react";
import type { Metadata } from "next";
import { Receipt } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Amount, CREDIT_KIND_LABEL } from "@/components/booking";
import { Card, EmptyState, PageSkeleton, Table, THead, TBody, Th, Td } from "@/components/ui";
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
    <AppShell user={user} title="Credit transactions" subtitle="Every entry in the credit ledger, newest first." wide>
      <Card>
        {rows.length === 0 ? (
          <EmptyState icon={Receipt} title="No transactions yet" />
        ) : (
          <Table>
              <THead>
                <tr>
                  <Th>Time</Th>
                  <Th>Customer</Th>
                  <Th>Type</Th>
                  <Th>Details</Th>
                  <Th className="text-right">Amount</Th>
                </tr>
              </THead>
              <TBody>
                {rows.map((e) => (
                  <tr key={e.id}>
                    <Td className="whitespace-nowrap">{formatKL(e.createdAt)}</Td>
                    <Td>
                      {e.user.name} <span className="text-subtle">{e.user.email}</span>
                    </Td>
                    <Td>{CREDIT_KIND_LABEL[e.kind]}</Td>
                    <Td className="text-muted">{e.note}</Td>
                    <Td className="text-right">
                      <Amount sen={e.amountSen} />
                    </Td>
                  </tr>
                ))}
              </TBody>
            </Table>
        )}
      </Card>
    </AppShell>
  );
}
