"use client";

import { useActionState, useState } from "react";
import { Alert, Button, Field } from "@/components/ui";
import { topUpAction } from "./actions";

const PRESETS = ["10", "20", "50", "100"];

export function TopUpForm({ minLabel, maxLabel }: { minLabel: string; maxLabel: string }) {
  const [state, action, pending] = useActionState(topUpAction, undefined);
  const [amount, setAmount] = useState("20");

  return (
    <form action={action} className="flex flex-col gap-3">
      {state?.ok && state.message ? <Alert tone="success">{state.message}</Alert> : null}
      <div className="grid grid-cols-4 gap-2" role="group" aria-label="Quick amounts">
        {PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setAmount(p)}
            aria-pressed={amount === p}
            className="rounded-lg border border-line-strong py-2 font-medium text-fg hover:bg-surface-2 aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-accent-text"
          >
            RM {p}
          </button>
        ))}
      </div>
      <Field
        label="Amount (RM)"
        name="amount"
        inputMode="decimal"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        required
        errors={state?.errors?.amount}
      />
      <p className="text-xs text-subtle">
        Between {minLabel} and {maxLabel}. Payment is simulated: no card is charged.
      </p>
      <Button type="submit" disabled={pending}>
        {pending ? "Processing…" : `Pay RM ${amount || "0"} (simulated)`}
      </Button>
    </form>
  );
}
