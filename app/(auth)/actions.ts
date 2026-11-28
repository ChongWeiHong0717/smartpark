"use server";

import { redirect } from "next/navigation";
import { clearSessionCookie, setSessionCookie } from "@/lib/auth/cookies";
import { getCurrentSession } from "@/lib/auth/dal";
import { createSession, invalidateSession } from "@/lib/auth/session";
import { homeFor } from "@/lib/roles";
import { fieldErrors, loginSchema, registerSchema, type FormState } from "@/lib/validation/auth";
import { authenticate, registerCustomer } from "@/services/auth";

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  const result = await authenticate(parsed.data.email, parsed.data.password);
  if (!result.ok) return { message: result.error };

  const { token, expiresAt } = await createSession(result.data.id);
  await setSessionCookie(token, expiresAt);
  redirect(homeFor(result.data.role));
}

export async function registerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const input = {
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  };
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  const result = await registerCustomer(parsed.data);
  if (!result.ok) {
    return result.field ? { errors: { [result.field]: [result.error] } } : { message: result.error };
  }

  const { token, expiresAt } = await createSession(result.data.id);
  await setSessionCookie(token, expiresAt);
  redirect(homeFor(result.data.role));
}

export async function logoutAction(): Promise<void> {
  const current = await getCurrentSession();
  if (current) await invalidateSession(current.session.id);
  await clearSessionCookie();
  redirect("/login");
}
