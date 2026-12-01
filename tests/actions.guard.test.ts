import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// In-memory cookie jar standing in for next/headers.
const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
}));

class RedirectSignal extends Error {
  constructor(public readonly to: string) {
    super(`redirect:${to}`);
  }
}
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new RedirectSignal(to);
  },
}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

import { db } from "@/lib/db";
import { SESSION_COOKIE } from "@/lib/auth/cookies";
import { createSession, hashToken } from "@/lib/auth/session";
import { AuthorizationError, type Role } from "@/lib/roles";
import { loginAction, logoutAction, registerAction } from "@/app/(auth)/actions";
import { addVehicleAction, removeVehicleAction } from "@/app/customer/vehicles/actions";
import { createSecurityUserAction, setUserActiveAction } from "@/app/admin/users/actions";
import { saveLayoutAction } from "@/app/admin/carparks/[id]/layout/actions";
import { createCarparkAction, deleteCarparkAction, updateCarparkAction } from "@/app/admin/carparks/actions";
import { topUpAction } from "@/app/customer/credits/actions";
import { bookAction, quoteAction } from "@/app/customer/book/actions";
import {
  cancelAction,
  checkInAction,
  checkOutAction,
  payAtGateAction,
  payPenaltyAction,
  reportSlotAction,
} from "@/app/customer/reservations/actions";
import {
  confirmLeftAction,
  decideReportAction,
  paidAtOfficeAction,
  penaltyPaidAtOfficeAction,
  startReviewAction,
} from "@/app/security/actions";
import { GET as getPhoto } from "@/app/violations/photos/[id]/route";
import { markAllReadAction } from "@/app/notifications/actions";
import { decideCompensationAction } from "@/app/admin/compensation/actions";
import { createReservation, checkIn } from "@/services/reservations";
import { submitReport } from "@/services/violations";
import { booking, bookingCarpark, customerWithCredit, klAt, NOW } from "./support/booking";
import { updateSettingsAction } from "@/app/admin/settings/actions";
import { runTimedRulesAction } from "@/app/admin/actions";
import { clockAction } from "@/app/clock-actions";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { createUser, resetDb } from "./support/db";
import { createCarpark } from "./support/map";

function form(values: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(values)) fd.set(k, v);
  return fd;
}

async function signInAs(role: Role) {
  const user = await createUser(role);
  const { token } = await createSession(user.id);
  jar.set(SESSION_COOKIE, token);
  return user;
}

beforeEach(async () => {
  jar.clear();
  await resetDb();
});

const vehicleForm = () => form({ plateNumber: "WXY1234" });
const securityForm = () => form({ name: "Guard", email: "guard@test.local", password: "password123" });

describe("unauthenticated requests", () => {
  it.each([
    ["addVehicleAction", () => addVehicleAction(undefined, vehicleForm())],
    ["removeVehicleAction", () => removeVehicleAction(undefined, form({ vehicleId: "1" }))],
    ["createSecurityUserAction", () => createSecurityUserAction(undefined, securityForm())],
    ["setUserActiveAction", () => setUserActiveAction(undefined, form({ userId: "1", active: "false" }))],
  ])("%s redirects to /login", async (_name, call) => {
    await expect(call()).rejects.toMatchObject({ to: "/login" });
  });

  it("a forged cookie is treated as logged out", async () => {
    jar.set(SESSION_COOKIE, "forged-token");
    await expect(addVehicleAction(undefined, vehicleForm())).rejects.toMatchObject({ to: "/login" });
  });
});

describe("wrong role", () => {
  it.each(["security", "admin"] as const)("%s cannot add vehicles", async (role) => {
    await signInAs(role);
    await expect(addVehicleAction(undefined, vehicleForm())).rejects.toThrow(AuthorizationError);
    expect(await db.vehicle.count()).toBe(0);
  });

  it.each(["customer", "security"] as const)("%s cannot create security accounts or disable users", async (role) => {
    const actor = await signInAs(role);
    const victim = await createUser("customer");
    await expect(createSecurityUserAction(undefined, securityForm())).rejects.toThrow(AuthorizationError);
    await expect(
      setUserActiveAction(undefined, form({ userId: String(victim.id), active: "false" })),
    ).rejects.toThrow(AuthorizationError);

    expect(await db.user.count({ where: { role: "security", NOT: { id: actor.id } } })).toBe(0);
    expect((await db.user.findUniqueOrThrow({ where: { id: victim.id } })).isActive).toBe(true);
  });
});

describe("right role", () => {
  it("customer adds a vehicle; invalid input returns field errors", async () => {
    await signInAs("customer");
    expect(await addVehicleAction(undefined, vehicleForm())).toMatchObject({ ok: true });
    const bad = await addVehicleAction(undefined, form({ plateNumber: "##" }));
    expect(bad?.errors?.plateNumber?.length).toBeGreaterThan(0);
    expect(await db.vehicle.count()).toBe(1);
  });

  it("admin creates a security account; invalid input returns field errors", async () => {
    await signInAs("admin");
    expect(await createSecurityUserAction(undefined, securityForm())).toMatchObject({ ok: true });
    const bad = await createSecurityUserAction(undefined, form({ name: "", email: "x", password: "1" }));
    expect(Object.keys(bad?.errors ?? {})).toEqual(expect.arrayContaining(["name", "email", "password"]));
  });

  it("admin rejects a malformed active flag", async () => {
    await signInAs("admin");
    const target = await createUser("customer");
    expect(await setUserActiveAction(undefined, form({ userId: String(target.id), active: "maybe" }))).toEqual({
      message: "Invalid request.",
    });
  });
});

describe("carpark and layout actions", () => {
  const layout = { width: 5, height: 5, cells: [{ x: 0, y: 0, kind: "entrance" }], slots: [] };
  const details = () => form({ name: "Basement 1", hourlyRate: "3.00" });

  it("redirect to /login without a session", async () => {
    await expect(saveLayoutAction(1, 0, layout)).rejects.toMatchObject({ to: "/login" });
    await expect(createCarparkAction(undefined, details())).rejects.toMatchObject({ to: "/login" });
    await expect(updateCarparkAction(undefined, form({ carparkId: "1", name: "A", hourlyRate: "1" }))).rejects.toMatchObject({
      to: "/login",
    });
    await expect(deleteCarparkAction(undefined, form({ carparkId: "1" }))).rejects.toMatchObject({ to: "/login" });
  });

  it.each(["customer", "security"] as const)("refuse %s users without writing", async (role) => {
    await signInAs(role);
    const carpark = await createCarpark();
    const id = String(carpark.id);
    await expect(saveLayoutAction(carpark.id, 0, layout)).rejects.toThrow(AuthorizationError);
    await expect(createCarparkAction(undefined, details())).rejects.toThrow(AuthorizationError);
    await expect(updateCarparkAction(undefined, form({ carparkId: id, name: "X", hourlyRate: "1" }))).rejects.toThrow(
      AuthorizationError,
    );
    await expect(deleteCarparkAction(undefined, form({ carparkId: id }))).rejects.toThrow(AuthorizationError);
    expect(await db.carpark.findMany({ select: { name: true } })).toEqual([{ name: "Test Carpark" }]);
    expect(await db.layoutCell.count()).toBe(0);
  });

  it("let admins create, edit, lay out and delete; invalid input returns field errors", async () => {
    await signInAs("admin");
    expect(await createCarparkAction(undefined, details())).toMatchObject({ ok: true });
    const bad = await createCarparkAction(undefined, form({ name: "", hourlyRate: "abc" }));
    expect(Object.keys(bad?.errors ?? {})).toEqual(["name"]);

    const carpark = await db.carpark.findFirstOrThrow();
    const id = String(carpark.id);
    expect(await updateCarparkAction(undefined, form({ carparkId: id, name: "Level G", hourlyRate: "4" }))).toMatchObject({
      ok: true,
    });
    expect(await updateCarparkAction(undefined, form({ carparkId: id, name: "Level G", hourlyRate: "x" }))).toMatchObject({
      errors: { hourlyRate: expect.any(Array) },
    });
    expect((await saveLayoutAction(carpark.id, 0, layout)).ok).toBe(true);
    expect(await saveLayoutAction(carpark.id, 1, { nonsense: true })).toMatchObject({ ok: false });
    expect(await deleteCarparkAction(undefined, form({ carparkId: id }))).toEqual({ ok: true });
    expect(await db.carpark.count()).toBe(0);
  });
});

describe("login, register and logout", () => {
  it("login sets a session cookie and redirects to the role's home", async () => {
    const user = await createUser("security", { email: "guard@test.local" });
    await expect(
      loginAction(undefined, form({ email: "guard@test.local", password: user.password })),
    ).rejects.toMatchObject({ to: "/security" });

    const token = jar.get(SESSION_COOKIE)!;
    expect(await db.session.findUnique({ where: { id: hashToken(token) } })).not.toBeNull();
  });

  it("login failure sets no cookie", async () => {
    await createUser("customer", { email: "c@test.local" });
    const result = await loginAction(undefined, form({ email: "c@test.local", password: "wrongpassword" }));
    expect(result?.message).toBeTruthy();
    expect(jar.has(SESSION_COOKIE)).toBe(false);
  });

  it("register creates a customer, ignores a role field and logs in", async () => {
    await expect(
      registerAction(
        undefined,
        form({ name: "Ali", email: "ali@test.local", password: "password123", confirmPassword: "password123", role: "admin" }),
      ),
    ).rejects.toMatchObject({ to: "/customer" });
    expect((await db.user.findUniqueOrThrow({ where: { email: "ali@test.local" } })).role).toBe("customer");
    expect(jar.has(SESSION_COOKIE)).toBe(true);
  });

  it("logout deletes the session row and the cookie", async () => {
    await signInAs("customer");
    await expect(logoutAction()).rejects.toMatchObject({ to: "/login" });
    expect(jar.has(SESSION_COOKIE)).toBe(false);
    expect(await db.session.count()).toBe(0);
  });
});

describe("credit, booking and settings actions", () => {
  const resForm = () => form({ reservationId: "1" });
  const bookForm = () => form({ carparkId: "1", vehicleId: "1", date: "2030-01-01", time: "10:00", durationMinutes: "60" });
  const settingsForm = () =>
    form(Object.fromEntries(Object.entries(DEFAULT_SETTINGS).map(([k, v]) => [k, k.endsWith("Sen") ? (v / 100).toFixed(2) : String(v)])));

  const customerOnly = [
    ["topUpAction", () => topUpAction(undefined, form({ amount: "20" }))],
    ["bookAction", () => bookAction(undefined, bookForm())],
    ["quoteAction", () => quoteAction({ carparkId: "1", vehicleId: "1", date: "2030-01-01", time: "10:00", durationMinutes: "60" })],
    ["cancelAction", () => cancelAction(undefined, resForm())],
    ["checkInAction", () => checkInAction(undefined, resForm())],
    ["checkOutAction", () => checkOutAction(undefined, resForm())],
    ["payAtGateAction", () => payAtGateAction(undefined, resForm())],
    ["reportSlotAction", () => reportSlotAction(undefined, resForm())],
    ["payPenaltyAction", () => payPenaltyAction(undefined, form({ penaltyId: "1" }))],
  ] as const;
  const staffOnly = [
    ["confirmLeftAction", () => confirmLeftAction(undefined, resForm())],
    ["paidAtOfficeAction", () => paidAtOfficeAction(undefined, resForm())],
    ["startReviewAction", () => startReviewAction(undefined, form({ reportId: "1" }))],
    ["decideReportAction", () => decideReportAction(undefined, form({ reportId: "1", decision: "reject", reason: "x" }))],
    ["penaltyPaidAtOfficeAction", () => penaltyPaidAtOfficeAction(undefined, form({ penaltyId: "1" }))],
  ] as const;

  it.each([...customerOnly, ...staffOnly, ["updateSettingsAction", () => updateSettingsAction(undefined, settingsForm())] as const])(
    "%s redirects to /login without a session",
    async (_name, call) => {
      await expect(call()).rejects.toMatchObject({ to: "/login" });
    },
  );

  it.each(["security", "admin"] as const)("%s cannot use customer credit and booking actions", async (role) => {
    await signInAs(role);
    for (const [, call] of customerOnly) await expect(call()).rejects.toThrow(AuthorizationError);
    expect(await db.creditEntry.count()).toBe(0);
  });

  it("customers cannot use security actions or change settings", async () => {
    await signInAs("customer");
    for (const [, call] of staffOnly) await expect(call()).rejects.toThrow(AuthorizationError);
    await expect(updateSettingsAction(undefined, settingsForm())).rejects.toThrow(AuthorizationError);
  });

  it("security cannot change settings", async () => {
    await signInAs("security");
    await expect(updateSettingsAction(undefined, settingsForm())).rejects.toThrow(AuthorizationError);
    expect(await db.setting.count()).toBe(0);
  });

  it("customer tops up; admin saves settings typed in ringgit", async () => {
    await signInAs("customer");
    expect(await topUpAction(undefined, form({ amount: "20" }))).toMatchObject({ ok: true });
    expect(await topUpAction(undefined, form({ amount: "1" }))).toMatchObject({ errors: { amount: expect.any(Array) } });
    jar.clear();
    await signInAs("admin");
    const fd = settingsForm();
    fd.set("topUpMinSen", "15.00");
    expect(await updateSettingsAction(undefined, fd)).toMatchObject({ ok: true });
    expect(await db.setting.findUnique({ where: { key: "topUpMinSen" } })).toMatchObject({ value: 1500 });
  });
});

describe("violation report actions and photos", () => {
  const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 9, 9, 9]);

  async function reportedPhoto() {
    const { carpark } = await bookingCarpark();
    const c = await customerWithCredit(5000, "AAA1");
    const res = await createReservation(c.user, booking(carpark.id, c.vehicle.id, "10:00", 60), NOW);
    if (!res.ok) throw new Error(res.error);
    await checkIn(c.user, res.data.id, klAt("10:00"));
    const rep = await submitReport(c.user, { reservationId: String(res.data.id) }, [{ bytes: JPEG }], klAt("10:05"));
    if (!rep.ok) throw new Error(rep.error);
    const photo = await db.violationPhoto.findFirstOrThrow();
    return { customer: c.user, reportId: rep.data.reportId, reservationId: res.data.id, photoId: photo.id };
  }

  const fetchPhoto = (id: number) => getPhoto(new Request(`http://localhost/violations/photos/${id}`) as never, { params: Promise.resolve({ id: String(id) }) });

  it("serves photos to the reporter and staff only", async () => {
    const { customer, photoId } = await reportedPhoto();
    expect((await fetchPhoto(photoId)).status).toBe(404); // not signed in

    const { token } = await createSession(customer.id);
    jar.set(SESSION_COOKIE, token);
    const mine = await fetchPhoto(photoId);
    expect(mine.status).toBe(200);
    expect(mine.headers.get("content-type")).toBe("image/jpeg");
    expect(new Uint8Array(await mine.arrayBuffer())).toEqual(JPEG);

    jar.clear();
    await signInAs("customer");
    expect((await fetchPhoto(photoId)).status).toBe(404);
    jar.clear();
    await signInAs("security");
    expect((await fetchPhoto(photoId)).status).toBe(200);
  });

  it("customer reports through the action with uploaded files; field errors come back", async () => {
    const { carpark } = await bookingCarpark();
    const c = await customerWithCredit(5000, "AAA1");
    const res = await createReservation(c.user, booking(carpark.id, c.vehicle.id, "10:00", 60), NOW);
    if (!res.ok) throw new Error(res.error);
    await checkIn(c.user, res.data.id, klAt("10:00"));
    const { token } = await createSession(c.user.id);
    jar.set(SESSION_COOKIE, token);

    const empty = form({ reservationId: String(res.data.id) });
    expect(await reportSlotAction(undefined, empty)).toMatchObject({ errors: { photos: expect.any(Array) } });
    const fd = form({ reservationId: String(res.data.id), description: "Blue van" });
    fd.append("photos", new File([JPEG], "plate.jpg", { type: "image/jpeg" }));
    expect(await reportSlotAction(undefined, fd)).toMatchObject({ ok: true, message: expect.stringContaining("moved to slot A-04") });
  });

  it("security decides through the action, reading checkboxes", async () => {
    const { reportId } = await reportedPhoto();
    await signInAs("security");
    expect(await startReviewAction(undefined, form({ reportId: String(reportId) }))).toMatchObject({ ok: true });
    const bad = await decideReportAction(undefined, form({ reportId: String(reportId), decision: "approve", offenderPlate: "BAD1", reason: "Found" }));
    expect(bad).toMatchObject({ message: expect.stringContaining("Reject the report instead") });
    const good = await decideReportAction(
      undefined,
      form({ reportId: String(reportId), decision: "approve", offenderPlate: "BAD1", reason: "Found", vehicleOnSite: "on" }),
    );
    expect(good).toMatchObject({ ok: true, message: expect.stringContaining("unregistered plate") });
  });
});

describe("compensation action", () => {
  const fd = () => form({ compensationId: "1", decision: "approve" });

  it("is admin-only", async () => {
    await expect(decideCompensationAction(undefined, fd())).rejects.toMatchObject({ to: "/login" });
    await signInAs("security");
    await expect(decideCompensationAction(undefined, fd())).rejects.toThrow(AuthorizationError);
    jar.clear();
    await signInAs("customer");
    await expect(decideCompensationAction(undefined, fd())).rejects.toThrow(AuthorizationError);
    jar.clear();
    await signInAs("admin");
    expect(await decideCompensationAction(undefined, fd())).toEqual({ message: "Compensation not found." });
  });
});

describe("notification actions", () => {
  it("need a session and only touch the signed-in user's notifications", async () => {
    await expect(markAllReadAction(undefined, form({}))).rejects.toMatchObject({ to: "/login" });
    const other = await createUser("customer");
    await db.notification.create({ data: { userId: other.id, title: "t", body: "b" } });
    const me = await signInAs("customer");
    await db.notification.create({ data: { userId: me.id, title: "t", body: "b" } });
    expect(await markAllReadAction(undefined, form({}))).toMatchObject({ ok: true, message: "1 notification marked as read." });
    expect(await db.notification.count({ where: { userId: other.id, readAt: null } })).toBe(1);
  });
});

describe("timed rules and simulated clock actions", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("redirect to /login without a session", async () => {
    vi.stubEnv("SIMULATED_CLOCK", "on");
    await expect(runTimedRulesAction(undefined, form({}))).rejects.toMatchObject({ to: "/login" });
    await expect(clockAction(undefined, form({ intent: "shift", minutes: "15" }))).rejects.toMatchObject({ to: "/login" });
    expect(await db.simulatedClock.count()).toBe(0);
  });

  it.each(["customer", "security"] as const)("%s cannot run the timed rules", async (role) => {
    await signInAs(role);
    await expect(runTimedRulesAction(undefined, form({}))).rejects.toThrow(AuthorizationError);
  });

  it("admin runs the timed rules", async () => {
    await signInAs("admin");
    expect(await runTimedRulesAction(undefined, form({}))).toMatchObject({ ok: true, message: expect.stringContaining("0 no-shows") });
  });

  it.each(["customer", "security", "admin"] as const)("%s can move the clock while it is on", async (role) => {
    vi.stubEnv("SIMULATED_CLOCK", "on");
    await signInAs(role);
    expect(await clockAction(undefined, form({ intent: "shift", minutes: "60" }))).toMatchObject({ ok: true });
    expect((await db.simulatedClock.findUniqueOrThrow({ where: { id: 1 } })).offsetSeconds).toBe(3600);
    expect(await clockAction(undefined, form({ intent: "reset" }))).toMatchObject({ ok: true });
    expect(await clockAction(undefined, form({ intent: "bogus" }))).toMatchObject({ message: "Unknown clock action." });
  });

  it("nobody can move the clock while it is off", async () => {
    vi.stubEnv("SIMULATED_CLOCK", "");
    await signInAs("admin");
    expect(await clockAction(undefined, form({ intent: "shift", minutes: "60" }))).toMatchObject({ message: "The simulated clock is turned off." });
    expect(await db.simulatedClock.count()).toBe(0);
  });
});
