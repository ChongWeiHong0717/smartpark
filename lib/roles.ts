import type { Role } from "@/generated/prisma/enums";

export type { Role };

export const ROLES = ["customer", "security", "admin"] as const satisfies readonly Role[];

/** Pure role check shared by pages, actions and services. */
export function isRoleAllowed(role: Role | null | undefined, allowed: readonly Role[]): boolean {
  return role != null && allowed.includes(role);
}

const HOME: Record<Role, string> = {
  customer: "/customer",
  security: "/security",
  admin: "/admin",
};

export function homeFor(role: Role): string {
  return HOME[role];
}

export class AuthorizationError extends Error {
  constructor(message = "You are not allowed to do that.") {
    super(message);
    this.name = "AuthorizationError";
  }
}

export type Actor = { id: number; role: Role };

/** Throws AuthorizationError unless the actor has one of the allowed roles. */
export function assertRole(actor: Actor | null | undefined, ...allowed: Role[]): asserts actor is Actor {
  if (!actor || !isRoleAllowed(actor.role, allowed)) throw new AuthorizationError();
}
