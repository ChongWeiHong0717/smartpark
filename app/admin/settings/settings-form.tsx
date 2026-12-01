"use client";

import { useActionState } from "react";
import { Alert, Button, Field } from "@/components/ui";
import { SETTING_DEFS, SETTING_KEYS, type Settings } from "@/lib/settings";
import { updateSettingsAction } from "./actions";

const UNIT_LABEL = { minutes: "minutes", hours: "hours", days: "days", months: "months", percent: "%", sen: "RM" } as const;

export function SettingsForm({ settings }: { settings: Settings }) {
  const [state, action, pending] = useActionState(updateSettingsAction, undefined);
  return (
    <form action={action} className="grid gap-x-6 gap-y-5 md:grid-cols-2">
      {state?.message ? (
        <div className="md:col-span-2">
          <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert>
        </div>
      ) : null}
      {SETTING_KEYS.map((key) => {
        const def = SETTING_DEFS[key];
        const money = def.unit === "sen";
        return (
          <div key={key} className="flex flex-col gap-1">
            <Field
              label={`${def.label} (${UNIT_LABEL[def.unit]})`}
              name={key}
              inputMode={money ? "decimal" : "numeric"}
              defaultValue={money ? (settings[key] / 100).toFixed(2) : String(settings[key])}
              required
              errors={state?.errors?.[key]}
            />
            <p className="text-xs text-subtle">
              {def.help} Allowed: {money ? `RM ${(def.min / 100).toFixed(2)}–${(def.max / 100).toFixed(2)}` : `${def.min}–${def.max}`}.
            </p>
          </div>
        );
      })}
      <Button type="submit" disabled={pending} className="md:col-span-2 md:justify-self-end">
        {pending ? "Saving…" : "Save settings"}
      </Button>
    </form>
  );
}
