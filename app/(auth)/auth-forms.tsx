"use client";

import { useActionState } from "react";
import { Alert, Button, Field } from "@/components/ui";
import { loginAction, registerAction } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      {state?.message ? <Alert>{state.message}</Alert> : null}
      <Field label="Email" name="email" type="email" autoComplete="email" required errors={state?.errors?.email} />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        errors={state?.errors?.password}
      />
      <Button type="submit" disabled={pending} className="mt-2 w-full">
        {pending ? "Logging in…" : "Log in"}
      </Button>
    </form>
  );
}

export function RegisterForm() {
  const [state, action, pending] = useActionState(registerAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      {state?.message ? <Alert>{state.message}</Alert> : null}
      <Field label="Full name" name="name" autoComplete="name" required maxLength={100} errors={state?.errors?.name} />
      <Field label="Email" name="email" type="email" autoComplete="email" required errors={state?.errors?.email} />
      <Field
        label="Password (at least 8 characters)"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        maxLength={128}
        errors={state?.errors?.password}
      />
      <Field
        label="Confirm password"
        name="confirmPassword"
        type="password"
        autoComplete="new-password"
        required
        errors={state?.errors?.confirmPassword}
      />
      <Button type="submit" disabled={pending} className="mt-2 w-full">
        {pending ? "Creating account…" : "Create account"}
      </Button>
    </form>
  );
}
