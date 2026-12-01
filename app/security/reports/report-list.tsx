import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { EmptyState, Plate } from "@/components/ui";
import { ReportStatusBadge } from "@/components/violations";
import { formatKL } from "@/lib/time";
import type { StaffReportRow } from "@/services/violations";

export function ReportList({ reports, empty }: { reports: StaffReportRow[]; empty: string }) {
  if (reports.length === 0) return <EmptyState icon={ShieldCheck} title={empty.replace(/\.$/, "")} />;
  return (
    <ul className="divide-y divide-line">
      {reports.map((r) => (
        <li key={r.id}>
          <Link href={`/security/reports/${r.id}`} className="-mx-3 flex items-center justify-between gap-3 rounded-xl px-3 py-3 transition hover:bg-surface-2">
            <div>
              <p className="font-medium text-fg">
                #{r.id} · {r.carparkName} slot {r.slotLabel}
              </p>
              <p className="text-sm text-muted">
                {formatKL(r.submittedAt)} · by {r.reporter.name} <Plate>{r.reporterPlate}</Plate> · {r.photoCount} photo
                {r.photoCount === 1 ? "" : "s"}
                {r.offenderPlate ? (
                  <>
                    {" "}
                    · offender <Plate>{r.offenderPlate}</Plate>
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
