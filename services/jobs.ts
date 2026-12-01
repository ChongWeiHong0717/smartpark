import "server-only";
import { appNow } from "@/services/clock";
import { expireCompensation } from "@/services/credits";
import { flagOverstays, markNoShows } from "@/services/reservations";
import { getSettings } from "@/services/settings";

export type TimedRulesResult = { noShows: number; overstaysFlagged: number; compensationExpired: number };

/**
 * Runs the time-based rules once: no-shows after the grace period, overstay flags (and their
 * penalties) after the end time, and expiry of unspent compensation credit. Safe to run
 * repeatedly. Uses the app clock unless `now` is given.
 */
export async function runTimedRules(nowArg?: Date): Promise<TimedRulesResult> {
  const now = nowArg ?? (await appNow());
  const settings = await getSettings();
  const noShows = await markNoShows(now, settings);
  const overstaysFlagged = await flagOverstays(now, settings);
  const compensationExpired = await expireCompensation(now);
  return { noShows, overstaysFlagged, compensationExpired };
}

export function describeTimedRules({ noShows, overstaysFlagged, compensationExpired }: TimedRulesResult): string {
  const parts = [
    `${noShows} no-show${noShows === 1 ? "" : "s"}`,
    `${overstaysFlagged} overstay${overstaysFlagged === 1 ? "" : "s"} flagged`,
    `compensation expired for ${compensationExpired} customer${compensationExpired === 1 ? "" : "s"}`,
  ];
  return parts.join(", ");
}
