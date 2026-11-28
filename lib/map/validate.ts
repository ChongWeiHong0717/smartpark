import { dijkstra } from "./dijkstra";
import { buildGraph, type Graph } from "./graph";
import { isDrivable, LIMITS, pointKey, step, type Layout, type Point } from "./types";

export type Issue = { code: string; message: string; x?: number; y?: number; key?: string };

export type LayoutValidation = {
  errors: Issue[];
  warnings: Issue[];
  graph: Graph;
  /** Route distance from the entrance per slot key; null when unreachable. */
  routeDistances: Map<string, number | null>;
};

export const LABEL_PATTERN = /^[A-Za-z0-9-]+$/;

function inBounds(p: Point, w: number, h: number) {
  return p.x >= 0 && p.y >= 0 && p.x < w && p.y < h;
}

/**
 * Checks a carpark layout. Errors block saving; warnings (unreachable slots) do not,
 * but unreachable slots get no route distance and are never assigned.
 */
export function validateLayout(layout: Layout): LayoutValidation {
  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  const { width, height } = layout;

  if (width < LIMITS.minGrid || height < LIMITS.minGrid || width > LIMITS.maxGridWidth || height > LIMITS.maxGridHeight) {
    errors.push({ code: "size", message: `Grid must be between ${LIMITS.minGrid}×${LIMITS.minGrid} and ${LIMITS.maxGridWidth}×${LIMITS.maxGridHeight}.` });
  }

  const seen = new Set<string>();
  const claim = (p: Point, what: string) => {
    if (!inBounds(p, width, height)) {
      errors.push({ code: "bounds", message: `${what} at (${p.x}, ${p.y}) is outside the grid.`, x: p.x, y: p.y });
      return;
    }
    const key = pointKey(p);
    if (seen.has(key)) errors.push({ code: "overlap", message: `Two items share (${p.x}, ${p.y}).`, x: p.x, y: p.y });
    seen.add(key);
  };

  for (const c of layout.cells) {
    claim(c, c.kind);
    if (c.kind === "oneway" && !c.direction) {
      errors.push({ code: "oneway", message: `One-way lane at (${c.x}, ${c.y}) has no direction.`, x: c.x, y: c.y });
    }
  }

  const labels = new Map<string, string>();
  for (const s of layout.slots) {
    claim(s, `Slot ${s.label}`);
    const label = s.label.trim();
    if (!label || label.length > LIMITS.maxLabelLength || !LABEL_PATTERN.test(label)) {
      errors.push({
        code: "label",
        message: `Slot at (${s.x}, ${s.y}) needs a label of 1-${LIMITS.maxLabelLength} letters, digits or hyphens.`,
        key: s.key,
      });
    } else if (labels.has(label.toUpperCase())) {
      errors.push({ code: "duplicateLabel", message: `Label ${label} is used more than once.`, key: s.key });
    } else {
      labels.set(label.toUpperCase(), s.key);
    }
  }

  const entrances = layout.cells.filter((c) => c.kind === "entrance");
  if (entrances.length !== 1) {
    errors.push({ code: "entrance", message: entrances.length === 0 ? "Add an entry gate." : "Use exactly one entry gate." });
  }

  const graph = buildGraph(layout);
  const routeDistances = new Map<string, number | null>();
  const dist = entrances.length === 1 && graph.entranceKey ? dijkstra(graph, graph.entranceKey).dist : null;
  const cellAt = new Map(layout.cells.map((c) => [pointKey(c), c]));

  for (const s of layout.slots) {
    const d = dist?.get(pointKey(s));
    routeDistances.set(s.key, d ?? null);
    if (dist && d === undefined) {
      const access = cellAt.get(pointKey(step(s, s.facing)));
      warnings.push({
        code: "unreachable",
        message: isDrivable(access?.kind)
          ? `Slot ${s.label} cannot be reached from the entry gate.`
          : `Slot ${s.label} does not face a road.`,
        key: s.key,
      });
    }
  }

  return { errors, warnings, graph, routeDistances };
}

