"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth/dal";
import { parseRMToSen } from "@/lib/money";
import { SETTING_DEFS, SETTING_KEYS } from "@/lib/settings";
import type { FormState } from "@/lib/validation/auth";
import { updateSettings } from "@/services/settings";

export async function updateSettingsAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("admin");
  const input: Record<string, unknown> = {};
  for (const key of SETTING_KEYS) {
    const raw = formData.get(key);
    // Money settings are typed in ringgit and stored in sen.
    input[key] = SETTING_DEFS[key].unit === "sen" && typeof raw === "string" ? (parseRMToSen(raw) ?? NaN) : raw;
  }
  const result = await updateSettings(user, input);
  if (!result.ok) return result.field ? { errors: { [result.field]: [result.error] } } : { message: result.error };
  refresh();
  return { ok: true, message: "Settings saved." };
}
