"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth/dal";
import { ROLES } from "@/lib/roles";
import { formatKL } from "@/lib/time";
import type { FormState } from "@/lib/validation/auth";
import { resetClock, setClock, shiftClock } from "@/services/clock";
import { describeTimedRules, runTimedRules } from "@/services/jobs";

/**
 * Moves the simulated clock (any signed-in role, only while SIMULATED_CLOCK=on), then applies
 * the timed rules straight away so no-shows and overstays show up at the new time.
 * `intent` is "shift" (with `minutes`), "set" (with `date` and `time` in Malaysia time) or "reset".
 */
export async function clockAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(...ROLES);
  const intent = formData.get("intent");
  const result =
    intent === "shift"
      ? await shiftClock(user, formData.get("minutes"))
      : intent === "set"
        ? await setClock(user, { date: formData.get("date"), time: formData.get("time") })
        : intent === "reset"
          ? await resetClock(user)
          : null;
  if (!result) return { message: "Unknown clock action." };
  if (!result.ok) return { message: result.error };
  const rules = await runTimedRules(result.data.now);
  refresh();
  const applied = rules.noShows + rules.overstaysFlagged > 0 ? ` Timed rules: ${describeTimedRules(rules)}.` : "";
  return { ok: true, message: `Clock set to ${formatKL(result.data.now)}.${applied}` };
}
