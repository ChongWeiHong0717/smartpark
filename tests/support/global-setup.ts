import { execSync } from "node:child_process";
import { loadTestEnv } from "./test-env";

/** Applies all migrations to smartpark_test once before the test run. */
export default function setup() {
  const url = loadTestEnv();
  execSync("npx prisma migrate deploy", {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: url },
  });
}
