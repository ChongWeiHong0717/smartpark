"use client";

import { useActionState, useEffect, useRef } from "react";
import { Alert, Button, Field } from "@/components/ui";
import { addVehicleAction, removeVehicleAction } from "./actions";

export function AddVehicleForm() {
  const [state, action, pending] = useActionState(addVehicleAction, undefined);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-3">
      {state?.ok && state.message ? <Alert tone="success">{state.message}</Alert> : null}
      <Field
        label="Plate number"
        name="plateNumber"
        placeholder="e.g. WXY 1234"
        autoCapitalize="characters"
        autoComplete="off"
        required
        maxLength={20}
        errors={state?.errors?.plateNumber}
      />
      <Button type="submit" disabled={pending}>
        {pending ? "Adding…" : "Add vehicle"}
      </Button>
    </form>
  );
}

export function RemoveVehicleButton({ vehicleId, plateNumber }: { vehicleId: number; plateNumber: string }) {
  const [state, action, pending] = useActionState(removeVehicleAction, undefined);
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="vehicleId" value={vehicleId} />
      {state?.message && !state.ok ? <span className="text-sm text-red-600">{state.message}</span> : null}
      <button
        type="submit"
        disabled={pending}
        aria-label={`Remove ${plateNumber}`}
        className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-red-50 hover:text-red-700 disabled:opacity-60"
      >
        {pending ? "Removing…" : "Remove"}
      </button>
    </form>
  );
}
