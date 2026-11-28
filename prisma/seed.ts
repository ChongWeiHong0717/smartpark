import "dotenv/config";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { hash } from "@node-rs/argon2";
import { PrismaClient, type Role } from "../generated/prisma/client";

if (process.env.NODE_ENV === "production") {
  throw new Error("Refusing to seed demo accounts in production.");
}

const url = new URL(process.env.DATABASE_URL ?? "");
const db = new PrismaClient({
  adapter: new PrismaMariaDb({
    host: url.hostname,
    port: url.port ? Number(url.port) : 3306,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, ""),
  }),
});

// Development-only demo accounts.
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

async function main() {
  for (const account of ACCOUNTS) {
    const passwordHash = await hash(account.password, { memoryCost: 19456, timeCost: 2, parallelism: 1 });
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
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
