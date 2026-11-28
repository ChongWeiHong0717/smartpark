import "server-only";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { invalidateUserSessions } from "@/lib/auth/session";
import { assertRole, ROLES, type Actor, type Role } from "@/lib/roles";
import { fail, isUniqueViolation, ok, type ServiceResult } from "@/lib/result";
import { createSecurityUserSchema, idSchema } from "@/lib/validation/auth";
import { EMAIL_TAKEN } from "@/services/auth";

export type UserDTO = {
  id: number;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  createdAt: Date;
};

export const CANNOT_DISABLE_SELF = "You cannot disable your own account.";
export const USER_NOT_FOUND = "User not found.";

const select = { id: true, name: true, email: true, role: true, isActive: true, createdAt: true } as const;

export async function listUsers(actor: Actor, roleFilter?: unknown): Promise<UserDTO[]> {
  assertRole(actor, "admin");
  const role = ROLES.find((r) => r === roleFilter);
  return db.user.findMany({
    where: role ? { role } : undefined,
    select,
    orderBy: [{ role: "asc" }, { createdAt: "asc" }],
  });
}

export async function createSecurityUser(actor: Actor, input: unknown): Promise<ServiceResult<UserDTO>> {
  assertRole(actor, "admin");
  const parsed = createSecurityUserSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return fail(issue?.message ?? "Invalid input.", issue?.path[0]?.toString());
  }
  const { name, email, password } = parsed.data;

  try {
    const user = await db.user.create({
      data: { name, email, passwordHash: await hashPassword(password), role: "security" },
      select,
    });
    return ok(user);
  } catch (error) {
    if (isUniqueViolation(error)) return fail(EMAIL_TAKEN, "email");
    throw error;
  }
}

/** Enables or disables an account. Disabling also ends all of that user's sessions. */
export async function setUserActive(
  actor: Actor,
  userId: unknown,
  active: boolean,
): Promise<ServiceResult<UserDTO>> {
  assertRole(actor, "admin");
  const parsed = idSchema.safeParse(userId);
  if (!parsed.success) return fail(USER_NOT_FOUND);
  if (parsed.data === actor.id && !active) return fail(CANNOT_DISABLE_SELF);

  const existing = await db.user.findUnique({ where: { id: parsed.data }, select: { id: true } });
  if (!existing) return fail(USER_NOT_FOUND);

  const user = await db.user.update({ where: { id: parsed.data }, data: { isActive: active }, select });
  if (!active) await invalidateUserSessions(user.id);
  return ok(user);
}
