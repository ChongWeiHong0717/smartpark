"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/validation/auth";
import { Alert, buttonClass } from "./ui";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

/** One-button form that posts hidden fields to a server action and shows its message. */
export function ActionButton({
  action,
  fields,
  label,
  pendingLabel,
  tone = "primary",
  confirm,
}: {
  action: Action;
  fields: Record<string, string | number>;
  label: string;
  pendingLabel: string;
  tone?: "primary" | "secondary" | "danger";
  confirm?: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
      className="flex flex-col gap-2"
    >
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {state?.message ? <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert> : null}
      <button type="submit" disabled={pending} className={buttonClass(tone)}>
        {pending ? pendingLabel : label}
      </button>
    </form>
  );
}
