import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { Card, PageSkeleton } from "@/components/ui";
import { requirePageRole } from "@/lib/auth/dal";
import { formatRM } from "@/lib/money";
import { formatKL } from "@/lib/time";
import { listCompensation, type CompensationRow } from "@/services/compensation";
import { CompensationDecisionForm } from "./decision-form";

export const metadata: Metadata = { title: "Compensation · SmartPark" };

export default function CompensationPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Compensation />
    </Suspense>
  );
}

function Summary({ c }: { c: CompensationRow }) {
  const h = c.reporterHistory;
  return (
    <div className="text-sm">
      <p className="font-medium text-slate-900">
        {formatRM(c.amountSen)} to {c.reporter.name}{" "}
        <span className="font-normal text-slate-500">
          ({c.hours} h at {formatRM(c.hourlyRateSen)}/h)
        </span>
      </p>
      <p className="text-slate-600">
        <Link href={`/security/reports/${c.report.id}`} className="text-blue-700 hover:underline">
          Report #{c.report.id}
        </Link>{" "}
        · {c.report.carparkName} slot {c.report.slotLabel}
        {c.report.offenderPlate ? (
          <>
            {" "}
            · offender <span className="font-mono">{c.report.offenderPlate}</span>
          </>
        ) : null}{" "}
        · approved by security {formatKL(c.createdAt)}
      </p>
      {c.report.decisionReason ? <p className="text-slate-600">Security: “{c.report.decisionReason}”</p> : null}
      <p className="text-xs text-slate-500">
        {c.reporter.email} · their compensation so far: {h.approved} approved, {h.declined} declined, {h.pending} pending
      </p>
    </div>
  );
}

async function Compensation() {
  const user = await requirePageRole("admin");
  const { pending, recent } = await listCompensation(user);
  return (
    <AppShell user={user} title="Compensation">
      <p className="-mt-2 text-sm text-slate-600">
        When security approves a report, the reporter&apos;s compensation waits here. Credit is only added once you approve it, so
        check the report and photos first.
      </p>
      <Card title={`Waiting for approval (${pending.length})`}>
        {pending.length === 0 ? (
          <p className="text-slate-600">Nothing to review.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {pending.map((c) => (
              <li key={c.id} className="flex flex-col gap-3 py-4">
                <Summary c={c} />
                <CompensationDecisionForm compensationId={c.id} amountLabel={formatRM(c.amountSen)} />
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Recently decided">
        {recent.length === 0 ? (
          <p className="text-slate-600">No decisions yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {recent.map((c) => (
              <li key={c.id} className="flex flex-col gap-1 py-3">
                <Summary c={c} />
                <p className={`text-sm ${c.status === "approved" ? "text-green-700" : "text-red-700"}`}>
                  {c.status === "approved" ? "Approved" : `Declined: ${c.declineReason}`}
                  {c.decidedAt ? ` · ${formatKL(c.decidedAt)}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </AppShell>
  );
}
