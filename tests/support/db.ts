import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import type { Role } from "@/lib/roles";

/** Empties every table in smartpark_test, children before parents. Add new models here. */
export async function resetDb(): Promise<void> {
  await db.$transaction([
    db.notification.deleteMany(),
    db.compensation.deleteMany(),
    db.penalty.deleteMany(),
    db.violationPhoto.deleteMany(),
    db.creditEntry.deleteMany(),
    db.violationReport.deleteMany(),
    db.reservationEvent.deleteMany(),
    db.reservation.deleteMany(),
    db.setting.deleteMany(),
    db.simulatedClock.deleteMany(),
    db.navEdge.deleteMany(),
    db.navNode.deleteMany(),
    db.slot.deleteMany(),
    db.layoutCell.deleteMany(),
    db.carpark.deleteMany(),
    db.session.deleteMany(),
    db.vehicle.deleteMany(),
    db.user.deleteMany(),
  ]);
}

let counter = 0;

export async function createUser(
  role: Role,
  overrides: { email?: string; password?: string; isActive?: boolean; name?: string } = {},
) {
  counter += 1;
  const password = overrides.password ?? "password123";
  const user = await db.user.create({
    data: {
      name: overrides.name ?? `${role} ${counter}`,
      email: overrides.email ?? `${role}${counter}@test.local`,
      passwordHash: await hashPassword(password),
      role,
      isActive: overrides.isActive ?? true,
    },
  });
  return { ...user, password };
}
