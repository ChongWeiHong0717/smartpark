import { ActionButton } from "@/components/action-button";
import { formatRM } from "@/lib/money";
import { formatKL } from "@/lib/time";
import { PENALTY_REASON_LABEL } from "@/lib/violations/status";
import type { PenaltyRow } from "@/services/penalties";
import { payPenaltyAction } from "./reservations/actions";

/** A customer's fines; unpaid ones get a simulated card payment button. */
export function PenaltyList({ penalties }: { penalties: PenaltyRow[] }) {
  return (
    <ul className="divide-y divide-slate-100">
      {penalties.map((p) => (
        <li key={p.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-medium text-slate-900">
              {PENALTY_REASON_LABEL[p.reason]} · {formatRM(p.amountSen)}
            </p>
            <p className="text-sm text-slate-600">
              <span className="font-mono">{p.plateNumber}</span> · {formatKL(p.issuedAt)}
              {p.settledAt
                ? ` · paid ${p.settledVia === "office" ? "at the security office" : "by card"} on ${formatKL(p.settledAt)}`
                : ""}
            </p>
          </div>
          {p.settledAt ? (
            <span className="text-sm text-green-700">Paid</span>
          ) : (
            <ActionButton
              action={payPenaltyAction}
              fields={{ penaltyId: p.id }}
              label={`Pay ${formatRM(p.amountSen)} by card (simulated)`}
              pendingLabel="Paying…"
            />
          )}
        </li>
      ))}
    </ul>
  );
}
