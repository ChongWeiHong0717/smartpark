import Link from "next/link";
import { ReportStatusBadge } from "@/components/violations";
import { formatKL } from "@/lib/time";
import type { StaffReportRow } from "@/services/violations";

export function ReportList({ reports, empty }: { reports: StaffReportRow[]; empty: string }) {
  if (reports.length === 0) return <p className="text-slate-600">{empty}</p>;
  return (
    <ul className="divide-y divide-slate-100">
      {reports.map((r) => (
        <li key={r.id}>
          <Link href={`/security/reports/${r.id}`} className="flex items-center justify-between gap-3 py-3 hover:bg-slate-50">
            <div>
              <p className="font-medium text-slate-900">
                #{r.id} · {r.carparkName} slot {r.slotLabel}
              </p>
              <p className="text-sm text-slate-600">
                {formatKL(r.submittedAt)} · by {r.reporter.name} (<span className="font-mono">{r.reporterPlate}</span>) · {r.photoCount} photo
                {r.photoCount === 1 ? "" : "s"}
                {r.offenderPlate ? (
                  <>
                    {" "}
                    · offender <span className="font-mono">{r.offenderPlate}</span>
                  </>
                ) : null}
              </p>
            </div>
            <ReportStatusBadge status={r.status} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
