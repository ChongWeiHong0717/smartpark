import "server-only";
import { db } from "@/lib/db";
import { assertRole, type Actor } from "@/lib/roles";
import { fail, isUniqueViolation, ok, type ServiceResult } from "@/lib/result";
import { idSchema, plateSchema } from "@/lib/validation/auth";

export type VehicleDTO = { id: number; plateNumber: string; createdAt: Date };

export const PLATE_ALREADY_ADDED = "This plate is already on your account.";
export const VEHICLE_NOT_FOUND = "Vehicle not found.";

const select = { id: true, plateNumber: true, createdAt: true } as const;

export async function listVehicles(actor: Actor): Promise<VehicleDTO[]> {
  assertRole(actor, "customer");
  return db.vehicle.findMany({ where: { userId: actor.id }, select, orderBy: { createdAt: "asc" } });
}

export async function addVehicle(actor: Actor, plateInput: unknown): Promise<ServiceResult<VehicleDTO>> {
  assertRole(actor, "customer");
  const parsed = plateSchema.safeParse(plateInput);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid plate.", "plateNumber");

  try {
    const vehicle = await db.vehicle.create({
      data: { userId: actor.id, plateNumber: parsed.data },
      select,
    });
    return ok(vehicle);
  } catch (error) {
    if (isUniqueViolation(error)) return fail(PLATE_ALREADY_ADDED, "plateNumber");
    throw error;
  }
}

export async function removeVehicle(actor: Actor, vehicleId: unknown): Promise<ServiceResult<null>> {
  assertRole(actor, "customer");
  const parsed = idSchema.safeParse(vehicleId);
  if (!parsed.success) return fail(VEHICLE_NOT_FOUND);

  // Scoped to the actor, so another customer's vehicle looks the same as a missing one.
  const { count } = await db.vehicle.deleteMany({ where: { id: parsed.data, userId: actor.id } });
  return count === 1 ? ok(null) : fail(VEHICLE_NOT_FOUND);
}
