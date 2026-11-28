"use client";

import { useActionState, useEffect, useRef } from "react";
import { Alert, Button, Field } from "@/components/ui";
import { createSecurityUserAction, setUserActiveAction } from "./actions";

export function CreateSecurityUserForm() {
  const [state, action, pending] = useActionState(createSecurityUserAction, undefined);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-3">
      {state?.message ? <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert> : null}
      <Field label="Full name" name="name" required maxLength={100} errors={state?.errors?.name} />
      <Field label="Email" name="email" type="email" autoComplete="off" required errors={state?.errors?.email} />
      <Field
        label="Initial password (at least 8 characters)"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        maxLength={128}
        errors={state?.errors?.password}
      />
      <Button type="submit" disabled={pending}>
        {pending ? "Creating…" : "Create security account"}
      </Button>
    </form>
  );
}

export function ToggleActiveButton({ userId, isActive }: { userId: number; isActive: boolean }) {
  const [state, action, pending] = useActionState(setUserActiveAction, undefined);
  return (
    <form action={action} className="flex flex-col items-end gap-1">
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="active" value={isActive ? "false" : "true"} />
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100 disabled:opacity-60"
      >
        {isActive ? "Disable" : "Enable"}
      </button>
      {state?.message && !state.ok ? <span className="text-xs text-red-600">{state.message}</span> : null}
    </form>
  );
}
