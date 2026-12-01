import "server-only";
import { db } from "@/lib/db";
import { routesFromEntrance, type Route } from "@/lib/map/route";
import { walkFromAccess, type WalkInfo } from "@/lib/map/walk";
import { pointKey, type Layout, type SlotDraft } from "@/lib/map/types";
import { validateLayout, type Issue } from "@/lib/map/validate";
import { assertRole, type Actor } from "@/lib/roles";
import { idSchema } from "@/lib/validation/auth";
import { layoutInputSchema, versionSchema } from "@/lib/validation/map";

export const LAYOUT_CONFLICT = "Someone else saved this layout in the meantime. Reload to see their changes.";
export const CARPARK_NOT_FOUND = "Carpark not found.";

export type CarparkLayout = {
  carpark: { id: number; name: string; hourlyRateSen: number; layoutVersion: number };
  layout: Layout;
  routeDistances: Record<string, number | null>;
  /** Route from the entry gate per slot key; null when unreachable. */
  routes: Record<string, Route | null>;
  /** Nearest mall entrance, lift or escalator per slot key, with the walking path; null when none. */
  walks: Record<string, WalkInfo | null>;
};

export type SaveLayoutResult =
  | { ok: true; data: CarparkLayout & { warnings: Issue[] } }
  | { ok: false; error: string; issues?: Issue[]; conflict?: boolean };

/** Loads a carpark's layout. Readable by every signed-in role. */
export async function getCarparkLayout(actor: Actor, carparkId: unknown): Promise<CarparkLayout | null> {
  assertRole(actor, "customer", "security", "admin");
  const id = idSchema.safeParse(carparkId);
  if (!id.success) return null;
  return loadLayout(id.data);
}

async function loadLayout(id: number): Promise<CarparkLayout | null> {
  const carpark = await db.carpark.findUnique({
    where: { id },
    include: {
      cells: { orderBy: [{ y: "asc" }, { x: "asc" }] },
      slots: { orderBy: [{ y: "asc" }, { x: "asc" }] },
    },
  });
  if (!carpark) return null;

  const routeDistances: Record<string, number | null> = {};
  const slots: SlotDraft[] = carpark.slots.map((s) => {
    const key = `slot${s.id}`;
    routeDistances[key] = s.routeDistance;
    return {
      id: s.id,
      key,
      label: s.label,
      x: s.x,
      y: s.y,
      facing: s.facing,
      isBuffer: s.isBuffer,
      isUnavailable: s.isUnavailable,
    };
  });

  const layout: Layout = {
    width: carpark.gridWidth,
    height: carpark.gridHeight,
    cells: carpark.cells.map((c) => ({ x: c.x, y: c.y, kind: c.kind, direction: c.direction })),
    slots,
  };

  return {
    carpark: {
      id: carpark.id,
      name: carpark.name,
      hourlyRateSen: carpark.hourlyRateSen,
      layoutVersion: carpark.layoutVersion,
    },
    layout,
    routeDistances,
    routes: routesFromEntrance(layout),
    walks: walkFromAccess(layout),
  };
}

/**
 * Recomputes every slot's walking distance from the saved layout without changing anything else.
 * For layouts saved before walking distances existed; the seed runs it, and reruns change nothing.
 */
export async function refreshWalkDistances(carparkId: number): Promise<void> {
  const loaded = await loadLayout(carparkId);
  if (!loaded) return;
  const walks = walkFromAccess(loaded.layout);
  await db.$transaction(
    loaded.layout.slots.map((s) => db.slot.update({ where: { id: s.id! }, data: { walkDistance: walks[s.key]?.distance ?? null } })),
  );
}

/**
 * Saves a whole carpark layout and rebuilds its navigation graph.
 * Runs in one transaction with the carpark row locked, and rejects the save
 * if the layout changed since `expectedVersion` was loaded.
 */
export async function saveLayout(
  actor: Actor,
  carparkId: unknown,
  expectedVersion: unknown,
  input: unknown,
): Promise<SaveLayoutResult> {
  assertRole(actor, "admin");
  const id = idSchema.safeParse(carparkId);
  const version = versionSchema.safeParse(expectedVersion);
  const parsed = layoutInputSchema.safeParse(input);
  if (!id.success || !version.success) return { ok: false, error: CARPARK_NOT_FOUND };
  if (!parsed.success) return { ok: false, error: "The layout data is invalid." };

  const layout: Layout = parsed.data;
  const keys = new Set(layout.slots.map((s) => s.key));
  const ids = layout.slots.flatMap((s) => (s.id === undefined ? [] : [s.id]));
  if (keys.size !== layout.slots.length || new Set(ids).size !== ids.length) {
    return { ok: false, error: "The layout data is invalid." };
  }
  const validation = validateLayout(layout);
  if (validation.errors.length > 0) {
    return { ok: false, error: validation.errors[0]!.message, issues: validation.errors };
  }

  const outcome = await db.$transaction(
    async (tx) => {
      const locked = await tx.$queryRaw<{ layoutVersion: number }[]>`
        SELECT layoutVersion FROM Carpark WHERE id = ${id.data} FOR UPDATE`;
      if (locked.length === 0) return { status: "missing" as const };
      if (Number(locked[0]!.layoutVersion) !== version.data) return { status: "conflict" as const };

      // A slot with an active booking cannot be removed, made unavailable or turned into a buffer slot.
      const draftById = new Map(layout.slots.flatMap((s) => (s.id === undefined ? [] : [[s.id, s] as const])));
      const busy = await tx.reservation.findMany({
        where: { carparkId: id.data, status: { in: ["booked", "checked_in"] }, slotId: { not: null } },
        select: { slotId: true, slotLabel: true },
        distinct: ["slotId"],
      });
      const blocked = busy.filter((r) => {
        const draft = draftById.get(r.slotId!);
        return !draft || draft.isUnavailable || draft.isBuffer;
      });
      if (blocked.length > 0) {
        return { status: "busy" as const, labels: blocked.map((r) => r.slotLabel).sort() };
      }

      // Cells: replace wholesale.
      await tx.layoutCell.deleteMany({ where: { carparkId: id.data } });
      if (layout.cells.length > 0) {
        await tx.layoutCell.createMany({
          data: layout.cells.map((c) => ({
            carparkId: id.data,
            x: c.x,
            y: c.y,
            kind: c.kind,
            direction: c.kind === "oneway" ? (c.direction ?? null) : null,
          })),
        });
      }

      // Graph first goes away so slot deletes don't trip over nav nodes.
      await tx.navEdge.deleteMany({ where: { carparkId: id.data } });
      await tx.navNode.deleteMany({ where: { carparkId: id.data } });

      // Slots: keep ids of slots that still exist, so future bookings keep pointing at them.
      const existing = await tx.slot.findMany({ where: { carparkId: id.data }, select: { id: true } });
      const existingIds = new Set(existing.map((s) => s.id));
      const kept = layout.slots.filter((s) => s.id !== undefined && existingIds.has(s.id));
      const keptIds = new Set(kept.map((s) => s.id!));
      const removed = [...existingIds].filter((sid) => !keptIds.has(sid));
      if (removed.length > 0) await tx.slot.deleteMany({ where: { id: { in: removed } } });

      // Two passes so that swapping labels or positions never hits a unique constraint.
      for (const s of kept) {
        await tx.slot.update({ where: { id: s.id! }, data: { label: `~${s.id}`, x: -s.id!, y: -1 } });
      }
      const walks = walkFromAccess(layout);
      const distances = (s: SlotDraft) => ({
        routeDistance: validation.routeDistances.get(s.key) ?? null,
        walkDistance: walks[s.key]?.distance ?? null,
      });
      const slotIdByKey = new Map<string, number>();
      for (const s of kept) {
        await tx.slot.update({
          where: { id: s.id! },
          data: slotData(s, distances(s)),
        });
        slotIdByKey.set(s.key, s.id!);
      }
      for (const s of layout.slots) {
        if (slotIdByKey.has(s.key)) continue;
        const created = await tx.slot.create({
          data: { carparkId: id.data, ...slotData(s, distances(s)) },
          select: { id: true },
        });
        slotIdByKey.set(s.key, created.id);
      }

      // Navigation graph.
      const { graph } = validation;
      if (graph.nodes.length > 0) {
        await tx.navNode.createMany({
          data: graph.nodes.map((n) => ({
            carparkId: id.data,
            x: n.x,
            y: n.y,
            kind: n.kind,
            slotId: n.slotKey ? slotIdByKey.get(n.slotKey)! : null,
          })),
        });
        const nodes = await tx.navNode.findMany({ where: { carparkId: id.data }, select: { id: true, x: true, y: true } });
        const nodeId = new Map(nodes.map((n) => [pointKey(n), n.id]));
        if (graph.edges.length > 0) {
          await tx.navEdge.createMany({
            data: graph.edges.map((e) => ({
              carparkId: id.data,
              fromId: nodeId.get(e.from)!,
              toId: nodeId.get(e.to)!,
              weight: e.weight,
            })),
          });
        }
      }

      await tx.carpark.update({
        where: { id: id.data },
        data: { gridWidth: layout.width, gridHeight: layout.height, layoutVersion: { increment: 1 } },
      });
      return { status: "saved" as const };
    },
    { timeout: 20_000, isolationLevel: "ReadCommitted" },
  );

  if (outcome.status === "missing") return { ok: false, error: CARPARK_NOT_FOUND };
  if (outcome.status === "conflict") return { ok: false, error: LAYOUT_CONFLICT, conflict: true };
  if (outcome.status === "busy") {
    return {
      ok: false,
      error: `${outcome.labels.join(", ")} ${outcome.labels.length === 1 ? "has" : "have"} active bookings, so ${outcome.labels.length === 1 ? "it" : "they"} cannot be removed, made unavailable or turned into buffer slots yet.`,
    };
  }

  const saved = (await loadLayout(id.data))!;
  return { ok: true, data: { ...saved, warnings: validation.warnings } };
}

function slotData(s: SlotDraft, distances: { routeDistance: number | null; walkDistance: number | null }) {
  return {
    label: s.label.trim(),
    x: s.x,
    y: s.y,
    facing: s.facing,
    isBuffer: s.isBuffer,
    isUnavailable: s.isUnavailable,
    ...distances,
  };
}
