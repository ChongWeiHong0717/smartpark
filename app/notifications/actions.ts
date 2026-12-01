"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth/dal";
import type { FormState } from "@/lib/validation/auth";
import { markAllRead } from "@/services/notifications";

export async function markAllReadAction(_prev: FormState, _formData: FormData): Promise<FormState> {
  void _formData;
  const user = await requireRole("customer", "security", "admin");
  const count = await markAllRead(user);
  refresh();
  return { ok: true, message: count === 1 ? "1 notification marked as read." : `${count} notifications marked as read.` };
}
