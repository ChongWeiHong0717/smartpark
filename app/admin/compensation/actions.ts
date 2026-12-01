"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth/dal";
import { formatRM } from "@/lib/money";
import type { FormState } from "@/lib/validation/auth";
import { decideCompensation } from "@/services/compensation";

export async function decideCompensationAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("admin");
  const result = await decideCompensation(user, {
    compensationId: formData.get("compensationId"),
    decision: formData.get("decision"),
    reason: formData.get("reason") ?? "",
  });
  if (!result.ok) return result.field ? { errors: { [result.field]: [result.error] } } : { message: result.error };
  refresh();
  return {
    ok: true,
    message:
      result.data.status === "approved"
        ? `${formatRM(result.data.amountSen)} credited to the reporter.`
        : "Compensation declined; the reporter has been told why.",
  };
}
