import * as z from "zod";
import { CELL_KINDS, DIRS, LIMITS } from "@/lib/map/types";
import { parseRMToSen } from "@/lib/money";

const coord = z.number().int().min(0).max(Math.max(LIMITS.maxGridWidth, LIMITS.maxGridHeight));
const dir = z.enum(DIRS);

const MAX_ITEMS = LIMITS.maxGridWidth * LIMITS.maxGridHeight;

export const layoutInputSchema = z.object({
  width: z.number().int().min(LIMITS.minGrid).max(LIMITS.maxGridWidth),
  height: z.number().int().min(LIMITS.minGrid).max(LIMITS.maxGridHeight),
  cells: z
    .array(
      z.object({
        x: coord,
        y: coord,
        kind: z.enum(CELL_KINDS),
        direction: dir.nullish(),
      }),
    )
    .max(MAX_ITEMS),
  slots: z
    .array(
      z.object({
        id: z.number().int().positive().optional(),
        key: z.string().min(1).max(64),
        label: z.string().trim().min(1).max(LIMITS.maxLabelLength),
        x: coord,
        y: coord,
        facing: dir,
        isBuffer: z.boolean(),
        isUnavailable: z.boolean(),
      }),
    )
    .max(MAX_ITEMS),
});

/** Carpark name and hourly rate as typed into a form (rate in RM, e.g. "3.50"). */
export const carparkDetailsSchema = z.object({
  name: z
    .string({ error: "Name is required." })
    .trim()
    .min(1, { error: "Name is required." })
    .max(LIMITS.maxNameLength, { error: `Name must be at most ${LIMITS.maxNameLength} characters.` }),
  hourlyRate: z
    .string({ error: "Hourly rate is required." })
    .transform((v, ctx) => {
      const sen = parseRMToSen(v);
      if (sen === null || sen > LIMITS.maxHourlyRateSen) {
        ctx.addIssue({
          code: "custom",
          message: `Enter an amount from 0.00 to ${(LIMITS.maxHourlyRateSen / 100).toFixed(2)}, e.g. 3.50.`,
        });
        return z.NEVER;
      }
      return sen;
    }),
});

export const versionSchema = z.number().int().min(0);
