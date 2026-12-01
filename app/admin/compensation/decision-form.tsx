"use client";

import { useActionState } from "react";
import { Alert, inputClass } from "@/components/ui";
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
      <label htmlFor={`reason-${compensationId}`} className="text-sm font-medium text-fg">
        Reason (needed to decline; sent to the reporter)
      </label>
      <input
        id={`reason-${compensationId}`}
        name="reason"
        maxLength={255}
        aria-invalid={reasonError ? true : undefined}
        className={inputClass}
      />
      {reasonError ? <p className="text-sm text-danger">{reasonError}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          name="decision"
          value="approve"
          disabled={pending}
          className="rounded-lg bg-accent px-4 py-2.5 font-medium text-white hover:bg-accent-hover disabled:opacity-60"
        >
          Approve {amountLabel}
        </button>
        <button
          type="submit"
          name="decision"
          value="decline"
          disabled={pending}
          className="rounded-lg border border-danger/30 bg-surface px-4 py-2.5 font-medium text-danger hover:bg-danger-soft disabled:opacity-60"
        >
          Decline
        </button>
      </div>
    </form>
  );
}
