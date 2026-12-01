"use client";

import { useActionState, useEffect, useRef } from "react";
import { Alert, Button, Field } from "@/components/ui";
import { LIMITS } from "@/lib/map/types";
import { createCarparkAction, deleteCarparkAction, updateCarparkAction } from "./actions";

export function CreateCarparkForm() {
  const [state, action, pending] = useActionState(createCarparkAction, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start">
      <div className="flex-1">
        <Field label="Carpark name" name="name" required maxLength={LIMITS.maxNameLength} placeholder="e.g. Basement 1" errors={state?.errors?.name} />
      </div>
      <div className="sm:w-40">
        <Field label="Hourly rate (RM)" name="hourlyRate" inputMode="decimal" required placeholder="e.g. 3.00" errors={state?.errors?.hourlyRate} />
      </div>
      <Button type="submit" disabled={pending} className="sm:mt-6">
        {pending ? "Adding…" : "Add carpark"}
      </Button>
      {state?.message ? (
        <div className="sm:basis-full">
          <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert>
        </div>
      ) : null}
    </form>
  );
}

export function CarparkDetailsForm({ carparkId, name, hourlyRateSen }: { carparkId: number; name: string; hourlyRateSen: number }) {
  const [state, action, pending] = useActionState(updateCarparkAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start">
      <input type="hidden" name="carparkId" value={carparkId} />
      <div className="flex-1">
        <Field label="Carpark name" name="name" required maxLength={LIMITS.maxNameLength} defaultValue={name} errors={state?.errors?.name} />
      </div>
      <div className="sm:w-40">
        <Field
          label="Hourly rate (RM)"
          name="hourlyRate"
          inputMode="decimal"
          required
          defaultValue={(hourlyRateSen / 100).toFixed(2)}
          errors={state?.errors?.hourlyRate}
        />
      </div>
      <Button type="submit" disabled={pending} className="sm:mt-6">
        {pending ? "Saving…" : "Save details"}
      </Button>
      {state?.message ? (
        <div className="sm:basis-full">
          <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert>
        </div>
      ) : null}
    </form>
  );
}

export function DeleteCarparkButton({ carparkId, name }: { carparkId: number; name: string }) {
  const [state, action, pending] = useActionState(deleteCarparkAction, undefined);
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm(`Delete “${name}” with its whole layout? This cannot be undone.`)) e.preventDefault();
      }}
      className="flex flex-col items-end gap-1"
    >
      <input type="hidden" name="carparkId" value={carparkId} />
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg border border-danger/30 px-3 py-1.5 text-sm text-danger hover:bg-danger-soft disabled:opacity-60"
      >
        {pending ? "Deleting…" : "Delete"}
      </button>
      {state?.message && !state.ok ? <span className="text-xs text-danger">{state.message}</span> : null}
    </form>
  );
}
