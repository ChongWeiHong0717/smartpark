"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth/dal";
import type { FormState } from "@/lib/validation/auth";
import { describeTimedRules, runTimedRules } from "@/services/jobs";

/** Runs the timed rules (no-shows, overstay fines, compensation expiry) now instead of waiting for `npm run jobs`. */
export async function runTimedRulesAction(_prev: FormState, _formData: FormData): Promise<FormState> {
  void _formData;
  await requireRole("admin");
  const result = await runTimedRules();
  refresh();
  return { ok: true, message: `Done: ${describeTimedRules(result)}.` };
}
