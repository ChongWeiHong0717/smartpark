import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { CircleCheck, HandCoins, History } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Card, PageSkeleton, EmptyState, Badge, Plate } from "@/components/ui";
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
      <p className="font-medium text-fg">
        {formatRM(c.amountSen)} to {c.reporter.name}{" "}
        <span className="font-normal text-subtle">
          ({c.hours} h at {formatRM(c.hourlyRateSen)}/h)
        </span>
      </p>
      <p className="text-muted">
        <Link href={`/security/reports/${c.report.id}`} className="text-accent-text hover:underline">
          Report #{c.report.id}
        </Link>{" "}
        · {c.report.carparkName} slot {c.report.slotLabel}
        {c.report.offenderPlate ? (
          <>
            {" "}
            · offender <Plate>{c.report.offenderPlate}</Plate>
          </>
        ) : null}{" "}
        · approved by security {formatKL(c.createdAt)}
      </p>
      {c.report.decisionReason ? <p className="text-muted">Security: “{c.report.decisionReason}”</p> : null}
      <p className="text-xs text-subtle">
        {c.reporter.email} · their compensation so far: {h.approved} approved, {h.declined} declined, {h.pending} pending
      </p>
    </div>
  );
}

async function Compensation() {
  const user = await requirePageRole("admin");
  const { pending, recent } = await listCompensation(user);
  return (
    <AppShell
      user={user}
      title="Compensation"
      subtitle="Credit for approved reports is only added once you approve it, so check the report and photos first."
    >
      <Card
        title="Waiting for approval"
        icon={HandCoins}
        action={<Badge tone={pending.length ? "warning" : "neutral"}>{pending.length}</Badge>}
      >
        {pending.length === 0 ? (
          <EmptyState icon={CircleCheck} title="Nothing to review" />
        ) : (
          <ul className="divide-y divide-line">
            {pending.map((c) => (
              <li key={c.id} className="flex flex-col gap-4 py-5 first:pt-0">
                <Summary c={c} />
                <CompensationDecisionForm compensationId={c.id} amountLabel={formatRM(c.amountSen)} />
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Recently decided" icon={History}>
        {recent.length === 0 ? (
          <EmptyState title="No decisions yet" />
        ) : (
          <ul className="divide-y divide-line">
            {recent.map((c) => (
              <li key={c.id} className="flex flex-col gap-1 py-3">
                <Summary c={c} />
                <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
                  <Badge tone={c.status === "approved" ? "success" : "danger"} dot>
                    {c.status === "approved" ? "Approved" : "Declined"}
                  </Badge>
                  {c.status === "declined" ? c.declineReason : null}
                  {c.decidedAt ? <span className="text-subtle">{formatKL(c.decidedAt)}</span> : null}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </AppShell>
  );
}
