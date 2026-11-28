"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth/dal";
import { createSecurityUserSchema, fieldErrors, type FormState } from "@/lib/validation/auth";
import { createSecurityUser, setUserActive } from "@/services/users";

export async function createSecurityUserAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole("admin");
  const parsed = createSecurityUserSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  const result = await createSecurityUser(admin, parsed.data);
  if (!result.ok) {
    return result.field ? { errors: { [result.field]: [result.error] } } : { message: result.error };
  }

  refresh();
  return { ok: true, message: `Created security account for ${result.data.email}.` };
}

export async function setUserActiveAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole("admin");
  const active = formData.get("active");
  if (active !== "true" && active !== "false") return { message: "Invalid request." };

  const result = await setUserActive(admin, formData.get("userId"), active === "true");
  if (!result.ok) return { message: result.error };

  refresh();
  return { ok: true };
}
