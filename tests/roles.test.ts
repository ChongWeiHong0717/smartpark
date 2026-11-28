import { describe, expect, it } from "vitest";
import { assertRole, AuthorizationError, homeFor, isRoleAllowed, ROLES, type Role } from "@/lib/roles";

describe("isRoleAllowed", () => {
  const cases: [Role | null, Role[], boolean][] = [
    ["customer", ["customer"], true],
    ["customer", ["security"], false],
    ["customer", ["admin"], false],
    ["security", ["security"], true],
    ["security", ["customer"], false],
    ["security", ["admin"], false],
    ["admin", ["admin"], true],
    ["admin", ["customer"], false],
    ["admin", ["security"], false],
    ["security", ["security", "admin"], true],
    ["customer", [], false],
    [null, ["customer", "security", "admin"], false],
  ];

  it.each(cases)("%s in %j -> %s", (role, allowed, expected) => {
    expect(isRoleAllowed(role, allowed)).toBe(expected);
  });
});

describe("homeFor", () => {
  it("maps each role to its own area", () => {
    expect(ROLES.map(homeFor)).toEqual(["/customer", "/security", "/admin"]);
  });
});

describe("assertRole", () => {
  it("throws AuthorizationError for a missing actor or wrong role", () => {
    expect(() => assertRole(null, "admin")).toThrow(AuthorizationError);
    expect(() => assertRole({ id: 1, role: "customer" }, "admin")).toThrow(AuthorizationError);
    expect(() => assertRole({ id: 1, role: "admin" }, "admin")).not.toThrow();
  });
});
