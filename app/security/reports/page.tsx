import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { Card, PageSkeleton } from "@/components/ui";
import { requirePageRole } from "@/lib/auth/dal";
import { REPORT_STATUS_LABEL, VIOLATION_STATUSES } from "@/lib/violations/status";
import { listReports } from "@/services/violations";
import { ReportList } from "./report-list";

export const metadata: Metadata = { title: "Violation reports · SmartPark" };

export default function ReportsPage({ searchParams }: PageProps<"/security/reports">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Reports searchParams={searchParams} />
    </Suspense>
  );
}

async function Reports({ searchParams }: { searchParams: PageProps<"/security/reports">["searchParams"] }) {
  const user = await requirePageRole("security", "admin");
  const { status } = await searchParams;
  const current = typeof status === "string" ? status : "";
  const reports = await listReports(user, current);
  const filters = [{ value: "", label: "All" }, ...VIOLATION_STATUSES.map((s) => ({ value: s, label: REPORT_STATUS_LABEL[s] }))];

  return (
    <AppShell user={user} title="Violation reports" subtitle="Reports of cars parked in someone else's slot.">
      <nav className="flex w-fit flex-wrap gap-1 rounded-xl border border-line bg-surface p-1 text-sm shadow-xs" aria-label="Filter by status">
        {filters.map((f) => (
          <Link
            key={f.value}
            href={f.value ? `/security/reports?status=${f.value}` : "/security/reports"}
            aria-current={current === f.value ? "page" : undefined}
            className="rounded-lg px-3 py-1.5 font-medium text-muted transition hover:bg-surface-2 hover:text-fg aria-[current=page]:bg-accent aria-[current=page]:text-accent-fg aria-[current=page]:shadow-sm"
          >
            {f.label}
          </Link>
        ))}
      </nav>
      <Card>
        <ReportList reports={reports} empty="No reports." />
      </Card>
    </AppShell>
  );
}
