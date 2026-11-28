import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { createSession, validateSessionToken } from "@/lib/auth/session";
import { AuthorizationError } from "@/lib/roles";
import { EMAIL_TAKEN } from "@/services/auth";
import { CANNOT_DISABLE_SELF, createSecurityUser, listUsers, setUserActive, USER_NOT_FOUND } from "@/services/users";
import { createUser, resetDb } from "./support/db";

beforeEach(resetDb);

const securityInput = { name: "Guard", email: "Guard@SmartPark.test", password: "password123" };

describe("createSecurityUser", () => {
  it("lets an admin create a security account", async () => {
    const admin = await createUser("admin");
    const result = await createSecurityUser(admin, { ...securityInput, role: "admin" });
    expect(result).toMatchObject({ ok: true, data: { email: "guard@smartpark.test", role: "security" } });
  });

  it("rejects a duplicate email", async () => {
    const admin = await createUser("admin");
    await createSecurityUser(admin, securityInput);
    expect(await createSecurityUser(admin, securityInput)).toEqual({ ok: false, error: EMAIL_TAKEN, field: "email" });
  });

  it("rejects non-admins", async () => {
    for (const role of ["customer", "security"] as const) {
      const actor = await createUser(role);
      await expect(createSecurityUser(actor, securityInput)).rejects.toThrow(AuthorizationError);
      await expect(listUsers(actor)).rejects.toThrow(AuthorizationError);
      await expect(setUserActive(actor, actor.id, false)).rejects.toThrow(AuthorizationError);
    }
    expect(await db.user.count({ where: { email: "guard@smartpark.test" } })).toBe(0);
  });
});

describe("listUsers", () => {
  it("filters by role and ignores an unknown filter", async () => {
    const admin = await createUser("admin");
    await createUser("customer");
    await createUser("security");

    expect((await listUsers(admin, "security")).map((u) => u.role)).toEqual(["security"]);
    expect(await listUsers(admin, "bogus")).toHaveLength(3);
    expect((await listUsers(admin))[0]).not.toHaveProperty("passwordHash");
  });
});

describe("setUserActive", () => {
  it("disabling a user ends their sessions, and they can be re-enabled", async () => {
    const admin = await createUser("admin");
    const customer = await createUser("customer");
    const { token } = await createSession(customer.id);

    expect(await setUserActive(admin, String(customer.id), false)).toMatchObject({ ok: true, data: { isActive: false } });
    expect(await db.session.count({ where: { userId: customer.id } })).toBe(0);
    expect(await validateSessionToken(token)).toBeNull();

    expect(await setUserActive(admin, customer.id, true)).toMatchObject({ ok: true, data: { isActive: true } });
  });

  it("does not let an admin disable themselves", async () => {
    const admin = await createUser("admin");
    expect(await setUserActive(admin, admin.id, false)).toEqual({ ok: false, error: CANNOT_DISABLE_SELF });
    expect((await db.user.findUniqueOrThrow({ where: { id: admin.id } })).isActive).toBe(true);
  });

  it("reports an unknown user", async () => {
    const admin = await createUser("admin");
    expect(await setUserActive(admin, 99999, false)).toEqual({ ok: false, error: USER_NOT_FOUND });
    expect(await setUserActive(admin, "abc", false)).toEqual({ ok: false, error: USER_NOT_FOUND });
  });
});
