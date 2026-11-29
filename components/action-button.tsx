"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/validation/auth";
import { Alert } from "./ui";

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
  const style =
    tone === "primary"
      ? "bg-blue-600 text-white hover:bg-blue-700"
      : tone === "danger"
        ? "border border-red-300 bg-white text-red-700 hover:bg-red-50"
        : "border border-slate-300 bg-white text-slate-800 hover:bg-slate-100";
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
      <button type="submit" disabled={pending} className={`rounded-lg px-4 py-2.5 font-medium disabled:opacity-60 ${style}`}>
        {pending ? pendingLabel : label}
      </button>
    </form>
  );
}
