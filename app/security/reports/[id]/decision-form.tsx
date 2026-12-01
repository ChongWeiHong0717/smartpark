"use client";

import { useActionState, useState } from "react";
import { Alert, Button, Field } from "@/components/ui";
import { decideReportAction } from "../../actions";

/** Approve or reject a violation report. The server enforces every rule again. */
export function DecisionForm({ reportId, suggestedPlate }: { reportId: number; suggestedPlate: string }) {
  const [state, action, pending] = useActionState(decideReportAction, undefined);
  const [decision, setDecision] = useState<"approve" | "reject">("approve");
  const [onSite, setOnSite] = useState(true);
  const [clear, setClear] = useState(true);
  const blocked = decision === "approve" && !onSite && !clear;

  if (state?.ok) return <Alert tone="success">{state.message}</Alert>;
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="reportId" value={reportId} />
      {state?.message ? <Alert>{state.message}</Alert> : null}

      <fieldset className="flex gap-4">
        <legend className="mb-1 text-sm font-medium text-slate-700">Decision</legend>
        {(["approve", "reject"] as const).map((d) => (
          <label key={d} className="flex items-center gap-2 text-sm">
            <input type="radio" name="decision" value={d} checked={decision === d} onChange={() => setDecision(d)} />
            {d === "approve" ? "Approve" : "Reject"}
          </label>
        ))}
      </fieldset>

      <div className="flex flex-col gap-2 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" name="vehicleOnSite" checked={onSite} onChange={(e) => setOnSite(e.target.checked)} />
          The vehicle was still in the slot when I arrived
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="photosClear" checked={clear} onChange={(e) => setClear(e.target.checked)} />
          The photos clearly show the plate and the slot number
        </label>
        {blocked ? (
          <p className="text-amber-700">The car had left and the photos are not clear: this report can only be rejected.</p>
        ) : null}
      </div>

      <Field
        label={decision === "approve" ? "Plate of the car in the slot" : "Plate of the car in the slot (if known)"}
        name="offenderPlate"
        defaultValue={suggestedPlate}
        autoCapitalize="characters"
        required={decision === "approve"}
        errors={state?.errors?.offenderPlate}
      />
      <Field label="Reason (shown to the customer)" name="reason" maxLength={255} required errors={state?.errors?.reason} />
      <div className="flex flex-col gap-1">
        <label htmlFor="notes" className="text-sm font-medium text-slate-700">
          Investigation notes (staff only)
        </label>
        <textarea
          id="notes"
          name="notes"
          rows={4}
          maxLength={5000}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
        />
        {state?.errors?.notes?.[0] ? <p className="text-sm text-red-600">{state.errors.notes[0]}</p> : null}
      </div>
      <Button type="submit" disabled={pending || blocked}>
        {pending ? "Saving…" : decision === "approve" ? "Approve report" : "Reject report"}
      </Button>
    </form>
  );
}
