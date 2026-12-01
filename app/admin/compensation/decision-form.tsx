"use client";

import { useActionState } from "react";
import { Alert } from "@/components/ui";
import { decideCompensationAction } from "./actions";

/** Approve, or decline with a reason that is sent to the reporter. */
export function CompensationDecisionForm({ compensationId, amountLabel }: { compensationId: number; amountLabel: string }) {
  const [state, action, pending] = useActionState(decideCompensationAction, undefined);
  if (state?.ok) return <Alert tone="success">{state.message}</Alert>;
  const reasonError = state?.errors?.reason?.[0];
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="compensationId" value={compensationId} />
      {state?.message ? <Alert>{state.message}</Alert> : null}
      <label htmlFor={`reason-${compensationId}`} className="text-sm font-medium text-slate-700">
        Reason (needed to decline; sent to the reporter)
      </label>
      <input
        id={`reason-${compensationId}`}
        name="reason"
        maxLength={255}
        aria-invalid={reasonError ? true : undefined}
        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 aria-invalid:border-red-500"
      />
      {reasonError ? <p className="text-sm text-red-600">{reasonError}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          name="decision"
          value="approve"
          disabled={pending}
          className="rounded-lg bg-blue-600 px-4 py-2.5 font-medium text-white hover:bg-blue-700 disabled:opacity-60"
        >
          Approve {amountLabel}
        </button>
        <button
          type="submit"
          name="decision"
          value="decline"
          disabled={pending}
          className="rounded-lg border border-red-300 bg-white px-4 py-2.5 font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
        >
          Decline
        </button>
      </div>
    </form>
  );
}
