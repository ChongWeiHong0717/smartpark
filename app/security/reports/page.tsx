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
    <AppShell user={user} title="Violation reports">
      <nav className="flex flex-wrap gap-2 text-sm" aria-label="Filter by status">
        {filters.map((f) => (
          <Link
            key={f.value}
            href={f.value ? `/security/reports?status=${f.value}` : "/security/reports"}
            aria-current={current === f.value ? "page" : undefined}
            className="rounded-full border border-slate-300 px-3 py-1 text-slate-700 hover:bg-slate-100 aria-[current=page]:border-blue-600 aria-[current=page]:bg-blue-50 aria-[current=page]:text-blue-800"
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
