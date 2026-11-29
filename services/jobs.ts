import "server-only";
import { appNow } from "@/services/clock";
import { flagOverstays, markNoShows } from "@/services/reservations";
import { getSettings } from "@/services/settings";

export type TimedRulesResult = { noShows: number; overstaysFlagged: number };

/**
 * Runs the time-based booking rules once: no-shows after the grace period and overstay flags
 * after the end time. Safe to run repeatedly. Uses the app clock unless `now` is given.
 */
export async function runTimedRules(nowArg?: Date): Promise<TimedRulesResult> {
  const now = nowArg ?? (await appNow());
  const settings = await getSettings();
  const noShows = await markNoShows(now, settings);
  const overstaysFlagged = await flagOverstays(now);
  return { noShows, overstaysFlagged };
}

export function describeTimedRules({ noShows, overstaysFlagged }: TimedRulesResult): string {
  const parts = [
    `${noShows} no-show${noShows === 1 ? "" : "s"}`,
    `${overstaysFlagged} overstay${overstaysFlagged === 1 ? "" : "s"} flagged`,
  ];
  return parts.join(", ");
}
