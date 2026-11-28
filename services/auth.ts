import "server-only";
import { db } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { fail, isUniqueViolation, ok, type ServiceResult } from "@/lib/result";
import type { SessionUser } from "@/lib/auth/session";
import { loginSchema, registerSchema } from "@/lib/validation/auth";

export const INVALID_LOGIN = "Incorrect email or password.";
export const EMAIL_TAKEN = "An account with this email already exists.";

// Hash of a random throwaway password, verified when the email is unknown so a
// failed login takes about as long whether or not the account exists.
let dummyHash: Promise<string> | null = null;
function getDummyHash() {
  dummyHash ??= hashPassword("not-a-real-password-" + Math.random());
  return dummyHash;
}

/**
 * Self-registration. Always creates a customer: any role in the input is ignored.
 * Input is validated here as well as in the action.
 */
export async function registerCustomer(input: unknown): Promise<ServiceResult<SessionUser>> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid input.");
  const { name, email, password } = parsed.data;

  try {
    const user = await db.user.create({
      data: { name, email, passwordHash: await hashPassword(password), role: "customer" },
      select: { id: true, name: true, email: true, role: true },
    });
    return ok(user);
  } catch (error) {
    if (isUniqueViolation(error)) return fail(EMAIL_TAKEN, "email");
    throw error;
  }
}

export async function authenticate(email: unknown, password: unknown): Promise<ServiceResult<SessionUser>> {
  const parsed = loginSchema.safeParse({ email, password });
  if (!parsed.success) return fail(INVALID_LOGIN);

  const user = await db.user.findUnique({ where: { email: parsed.data.email } });
  if (!user) {
    await verifyPassword(await getDummyHash(), parsed.data.password);
    return fail(INVALID_LOGIN);
  }
  const valid = await verifyPassword(user.passwordHash, parsed.data.password);
  if (!valid || !user.isActive) return fail(INVALID_LOGIN);

  return ok({ id: user.id, name: user.name, email: user.email, role: user.role });
}
