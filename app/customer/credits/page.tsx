import { Suspense } from "react";
import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { Amount, BalanceTile, CREDIT_KIND_LABEL } from "@/components/booking";
import { Card, PageSkeleton } from "@/components/ui";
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
    <AppShell user={user} title="Credits">
      <BalanceTile balanceSen={balance} />
      <Card title="Top up">
        <TopUpForm minLabel={formatRM(settings.topUpMinSen)} maxLabel={formatRM(settings.topUpMaxSen)} />
      </Card>
      <Card title="History">
        {entries.length === 0 ? (
          <p className="text-slate-600">No transactions yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {entries.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-medium text-slate-900">{CREDIT_KIND_LABEL[e.kind]}</p>
                  <p className="text-xs text-slate-500">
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
