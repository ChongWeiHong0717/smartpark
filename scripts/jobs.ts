/**
 * Runs the timed booking rules (no-shows, overstay flags) once a minute.
 *   npm run jobs            keep running until Ctrl+C
 *   npm run jobs -- --once  run a single pass and exit
 */
import "dotenv/config";
import { db } from "@/lib/db";
import { formatKL } from "@/lib/time";
import { appNow } from "@/services/clock";
import { describeTimedRules, runTimedRules } from "@/services/jobs";

const INTERVAL_MS = 60_000;
const once = process.argv.includes("--once");

async function pass(): Promise<void> {
  const now = await appNow();
  const result = await runTimedRules(now);
  if (once || result.noShows > 0 || result.overstaysFlagged > 0) {
    console.log(`[${formatKL(now)}] ${describeTimedRules(result)}`);
  }
}

async function main(): Promise<void> {
  if (once) {
    await pass();
    return;
  }
  console.log(`Timed rules running every ${INTERVAL_MS / 1000} s. Press Ctrl+C to stop.`);
  let stopping = false;
  let timer: NodeJS.Timeout | undefined;
  const stop = () => {
    stopping = true;
    if (timer) clearTimeout(timer);
    void db.$disconnect().then(() => process.exit(0));
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);

  const loop = async () => {
    try {
      await pass();
    } catch (error) {
      console.error("Timed rules failed:", error);
    }
    if (!stopping) timer = setTimeout(loop, INTERVAL_MS);
  };
  await loop();
}

main()
  .then(async () => {
    if (once) await db.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await db.$disconnect();
    process.exit(1);
  });
