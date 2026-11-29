import { connection } from "next/server";
import { klDateString, klTimeString } from "@/lib/time";
import { getClock } from "@/services/clock";
import { SimClockControls } from "./sim-clock-controls";

/** Amber testing bar shown on signed-in pages while the simulated clock is on. Renders nothing otherwise. */
export async function SimClockBar() {
  await connection();
  const clock = await getClock();
  if (!clock.enabled) return null;
  return (
    <SimClockControls
      nowMs={clock.now.getTime()}
      offsetSeconds={clock.offsetSeconds}
      defaultDate={klDateString(clock.now)}
      defaultTime={klTimeString(clock.now)}
    />
  );
}
