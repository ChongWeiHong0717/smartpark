import { Suspense } from "react";
import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { Amount, BalanceTile, CREDIT_KIND_LABEL } from "@/components/booking";
import { CirclePlus, Receipt } from "lucide-react";
import { Card, EmptyState, PageSkeleton } from "@/components/ui";
import { requirePageRole } from "@/lib/auth/dal";
import { formatRM } from "@/lib/money";
import { formatKL } from "@/lib/time";
import { getMyBalance, listMyEntries } from "@/services/credits";
import { getSettings } from "@/services/settings";
import { TopUpForm } from "./top-up-form";

export const metadata: Metadata = { title: "Credits · SmartPark" };

export default function CreditsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Credits />
    </Suspense>
  );
}

async function Credits() {
  const user = await requirePageRole("customer");
  const [balance, entries, settings] = await Promise.all([getMyBalance(user), listMyEntries(user), getSettings()]);

  return (
    <AppShell user={user} title="Credits" subtitle="Top up your wallet and see every transaction.">
      <div className="grid gap-4 md:grid-cols-2">
        <BalanceTile balanceSen={balance} />
        <Card title="Top up" icon={CirclePlus}>
          <TopUpForm minLabel={formatRM(settings.topUpMinSen)} maxLabel={formatRM(settings.topUpMaxSen)} />
        </Card>
      </div>
      <Card title="History" icon={Receipt}>
        {entries.length === 0 ? (
          <EmptyState icon={Receipt} title="No transactions yet">Top-ups, bookings and refunds will be listed here.</EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {entries.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-medium text-fg">{CREDIT_KIND_LABEL[e.kind]}</p>
                  <p className="text-xs text-subtle">
                    {e.note} · {formatKL(e.createdAt)}
                  </p>
                </div>
                <Amount sen={e.amountSen} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </AppShell>
  );
}
