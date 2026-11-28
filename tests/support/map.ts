import { db } from "@/lib/db";

/** Creates a bare carpark row for tests. */
export async function createCarpark(name = "Test Carpark") {
  return db.carpark.create({ data: { name, hourlyRateSen: 300 } });
}
