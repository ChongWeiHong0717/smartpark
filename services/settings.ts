import "server-only";
import { db } from "@/lib/db";
import { fail, ok, type ServiceResult } from "@/lib/result";
import { assertRole, type Actor } from "@/lib/roles";
import { checkSettingsConsistency, mergeSettings, SETTING_DEFS, SETTING_KEYS, type Settings } from "@/lib/settings";

type Client = Pick<typeof db, "setting">;

/** Current settings: stored admin overrides merged over the defaults. */
export async function getSettings(client: Client = db): Promise<Settings> {
  return mergeSettings(await client.setting.findMany({ select: { key: true, value: true } }));
}

/** Admin-only. Every key must be present and inside its range. */
export async function updateSettings(actor: Actor, input: Record<string, unknown>): Promise<ServiceResult<Settings>> {
  assertRole(actor, "admin");
  const next = {} as Settings;
  for (const key of SETTING_KEYS) {
    const def = SETTING_DEFS[key];
    const raw = input[key];
    const value = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw) : NaN;
    if (!Number.isInteger(value) || value < def.min || value > def.max) {
      return fail(`${def.label} must be a whole number from ${def.min} to ${def.max}.`, key);
    }
    next[key] = value;
  }
  const inconsistent = checkSettingsConsistency(next);
  if (inconsistent) return fail(inconsistent);

  await db.$transaction(
    SETTING_KEYS.map((key) =>
      db.setting.upsert({
        where: { key },
        update: { value: next[key], updatedById: actor.id },
        create: { key, value: next[key], updatedById: actor.id },
      }),
    ),
  );
  return ok(next);
}
