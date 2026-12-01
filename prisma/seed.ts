// Development seed. Run with `npm run db:seed` (tsx --conditions=react-server, so the
// app's server-only modules load and the seed uses the same services as the app).
import "dotenv/config";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { parseAsciiLayout } from "@/lib/map/ascii";
import type { Role } from "@/lib/roles";
import { createCarpark } from "@/services/carparks";
import { refreshWalkDistances, saveLayout } from "@/services/layouts";
import { SEED_CARPARKS } from "./seed-layouts";

if (process.env.NODE_ENV === "production") {
  throw new Error("Refusing to seed demo data in production.");
}

const ACCOUNTS: { email: string; name: string; role: Role; password: string; plates?: string[] }[] = [
  { email: "admin@smartpark.local", name: "Demo Admin", role: "admin", password: "admin12345" },
  { email: "security@smartpark.local", name: "Demo Security", role: "security", password: "security12345" },
  {
    email: "customer@smartpark.local",
    name: "Demo Customer",
    role: "customer",
    password: "customer12345",
    plates: ["WXY1234", "VAB5678"],
  },
];

async function seedAccounts() {
  for (const account of ACCOUNTS) {
    const passwordHash = await hashPassword(account.password);
    const user = await db.user.upsert({
      where: { email: account.email },
      update: { name: account.name, role: account.role, passwordHash, isActive: true },
      create: { email: account.email, name: account.name, role: account.role, passwordHash },
    });
    for (const plateNumber of account.plates ?? []) {
      await db.vehicle.upsert({
        where: { userId_plateNumber: { userId: user.id, plateNumber } },
        update: {},
        create: { userId: user.id, plateNumber },
      });
    }
    console.log(`${account.role.padEnd(9)} ${account.email} / ${account.password}`);
  }
  return db.user.findUniqueOrThrow({ where: { email: "admin@smartpark.local" } });
}

async function seedCarparks(admin: { id: number; role: Role }) {
  for (const { name, hourlyRate, prefix, rows } of SEED_CARPARKS) {
    let carpark = await db.carpark.findUnique({ where: { name } });
    if (!carpark) {
      const created = await createCarpark(admin, { name, hourlyRate });
      if (!created.ok) throw new Error(`Creating ${name} failed: ${created.error}`);
      carpark = await db.carpark.findUniqueOrThrow({ where: { id: created.data.id } });
    }
    if (carpark.layoutVersion > 0) {
      // Layouts saved before walking distances existed get them filled in; the layout itself is untouched.
      await refreshWalkDistances(carpark.id);
      console.log(`carpark   ${name}: layout already set, left unchanged (walking distances refreshed)`);
      continue;
    }
    const result = await saveLayout(admin, carpark.id, 0, parseAsciiLayout(rows, prefix));
    if (!result.ok) throw new Error(`Layout seed for ${name} failed: ${result.error}`);
    console.log(`carpark   ${name}: ${result.data.layout.slots.length} slots, ${result.data.warnings.length} warnings`);
  }
}

/** Gives the demo customer RM 50 of credit, only while they have no ledger entries at all. */
async function seedCredits() {
  const customer = await db.user.findUniqueOrThrow({ where: { email: "customer@smartpark.local" } });
  if ((await db.creditEntry.count({ where: { userId: customer.id } })) > 0) {
    console.log("credits   demo customer already has transactions, left unchanged");
    return;
  }
  await db.creditEntry.create({
    data: { userId: customer.id, amountSen: 5000, kind: "topup", note: "Demo top-up (seed)", createdById: customer.id },
  });
  console.log("credits   demo customer topped up RM 50.00");
}

async function main() {
  const admin = await seedAccounts();
  await seedCarparks(admin);
  await seedCredits();
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
