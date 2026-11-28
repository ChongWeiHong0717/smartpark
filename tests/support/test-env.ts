import { config } from "dotenv";

/** Loads .env.test (overriding anything from .env) and refuses any database but smartpark_test. */
export function loadTestEnv(): string {
  config({ path: ".env.test", override: true, quiet: true });
  const url = process.env.DATABASE_URL;
  if (!url || new URL(url).pathname !== "/smartpark_test") {
    throw new Error(`Tests must run against smartpark_test, got DATABASE_URL=${url ?? "(unset)"}`);
  }
  return url;
}
