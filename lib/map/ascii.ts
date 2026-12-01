import { nextLabel } from "./edit";
import { DIRS, isDrivable, pointKey, step, type Cell, type Dir, type Layout, type SlotDraft } from "./types";

/**
 * Builds a layout from ASCII rows. Used by the seed and by tests.
 *   .  empty          =  road           #  obstacle
 *   E  entrance       X  exit           > < ^ v  one-way lane
 *   S  slot           B  buffer slot    U  unavailable slot
 *   M  mall entrance  L  lift           /  escalator
 * A slot faces the first drivable neighbour in N, E, S, W order (N if none).
 * Slots are labelled in reading order: PREFIX-01, PREFIX-02, ...
 */
export function parseAsciiLayout(rows: string[], prefix = "A"): Layout {
  const height = rows.length;
  const width = Math.max(...rows.map((r) => r.length));
  const cells: Cell[] = [];
  const pending: { x: number; y: number; ch: string }[] = [];
  const arrows: Record<string, Dir> = { "^": "N", ">": "E", v: "S", "<": "W" };

  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch === "=") cells.push({ x, y, kind: "road" });
      else if (ch === "#") cells.push({ x, y, kind: "obstacle" });
      else if (ch === "E") cells.push({ x, y, kind: "entrance" });
      else if (ch === "X") cells.push({ x, y, kind: "exit" });
      else if (ch === "M") cells.push({ x, y, kind: "mall_entrance" });
      else if (ch === "L") cells.push({ x, y, kind: "lift" });
      else if (ch === "/") cells.push({ x, y, kind: "escalator" });
      else if (arrows[ch]) cells.push({ x, y, kind: "oneway", direction: arrows[ch] });
      else if (ch === "S" || ch === "B" || ch === "U") pending.push({ x, y, ch });
      else if (ch !== "." && ch !== " ") throw new Error(`Unknown map character "${ch}" at (${x}, ${y})`);
    });
  });

  const cellAt = new Map(cells.map((c) => [pointKey(c), c]));
  const slots: SlotDraft[] = [];
  for (const p of pending) {
    const facing = DIRS.find((d) => isDrivable(cellAt.get(pointKey(step(p, d)))?.kind)) ?? "N";
    slots.push({
      key: `ascii-${p.x}-${p.y}`,
      label: nextLabel(slots, prefix),
      x: p.x,
      y: p.y,
      facing,
      isBuffer: p.ch === "B",
      isUnavailable: p.ch === "U",
    });
  }
  return { width, height, cells, slots };
}
