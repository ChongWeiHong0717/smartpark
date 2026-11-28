import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { getSessionCookie } from "@/lib/auth/cookies";
import { validateSessionToken, type SessionUser, type ValidSession } from "@/lib/auth/session";
import { AuthorizationError, homeFor, isRoleAllowed, type Role } from "@/lib/roles";

/** Reads the cookie and validates the session against the database. Memoized per render. */
export const getCurrentSession = cache(async (): Promise<ValidSession | null> => {
  return validateSessionToken(await getSessionCookie());
});

export async function getCurrentUser(): Promise<SessionUser | null> {
  return (await getCurrentSession())?.user ?? null;
}

/** For pages: redirects to /login, or to the user's own home for a wrong role. */
export async function requirePageRole(...allowed: Role[]): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!isRoleAllowed(user.role, allowed)) redirect(homeFor(user.role));
  return user;
}

/** For server actions and route handlers: redirects to /login, throws AuthorizationError for a wrong role. */
export async function requireRole(...allowed: Role[]): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!isRoleAllowed(user.role, allowed)) throw new AuthorizationError();
  return user;
}
