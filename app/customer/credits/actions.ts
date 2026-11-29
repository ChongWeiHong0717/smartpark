"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth/dal";
import { formatRM } from "@/lib/money";
import type { FormState } from "@/lib/validation/auth";
import { topUp } from "@/services/credits";

export async function topUpAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("customer");
  const result = await topUp(user, formData.get("amount"));
  if (!result.ok) return { errors: { amount: [result.error] } };
  refresh();
  return { ok: true, message: `Added ${formatRM(result.data.amountSen)}. Your balance is ${formatRM(result.data.balanceSen)}.` };
}
