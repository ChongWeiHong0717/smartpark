import { cellKindFor, layoutFootprint, rotationDir, singleCellPiece, type LayoutPiece } from "./pieces";
import {
  LIMITS,
  pointKey,
  rotateDir,
  type Cell,
  type Layout,
  type Point,
  type SlotDraft,
} from "./types";

export type EditResult<T> = { ok: true; value: T } | { ok: false; reason: string };

const okR = <T>(value: T): EditResult<T> => ({ ok: true, value });
const no = <T>(reason: string): EditResult<T> => ({ ok: false, reason });

// ---------- carpark layout ----------

/** Identifies one placed item: a cell by position, or a slot by key. */
export type LayoutItemRef = { type: "cell"; x: number; y: number } | { type: "slot"; key: string };

function inBounds(p: Point, width: number, height: number): boolean {
  return p.x >= 0 && p.y >= 0 && p.x < width && p.y < height;
}

function occupied(layout: Layout, ignore?: LayoutItemRef): Set<string> {
  const taken = new Set<string>();
  for (const c of layout.cells) {
    if (ignore?.type === "cell" && ignore.x === c.x && ignore.y === c.y) continue;
    taken.add(pointKey(c));
  }
  for (const s of layout.slots) {
    if (ignore?.type === "slot" && ignore.key === s.key) continue;
    taken.add(pointKey(s));
  }
  return taken;
}

export function canPlaceCells(layout: Layout, cells: Point[], ignore?: LayoutItemRef): EditResult<null> {
  const taken = occupied(layout, ignore);
  for (const p of cells) {
    if (!inBounds(p, layout.width, layout.height)) return no("Outside the grid.");
    if (taken.has(pointKey(p))) return no("That space is already used.");
  }
  return okR(null);
}

/** Smallest unused label of the form `${prefix}-NN`, compared case-insensitively. */
export function nextLabel(slots: { label: string }[], prefix = "A"): string {
  const used = new Set(slots.map((s) => s.label.toUpperCase()));
  for (let n = 1; ; n++) {
    const label = `${prefix}-${String(n).padStart(2, "0")}`;
    if (!used.has(label.toUpperCase())) return label;
  }
}

let keyCounter = 0;
export function newKey(prefix: string): string {
  keyCounter += 1;
  return `${prefix}${Date.now().toString(36)}${keyCounter}`;
}

export function placeLayoutPiece(
  layout: Layout,
  piece: LayoutPiece,
  x: number,
  y: number,
  rotation: number,
  labelPrefix = "A",
): EditResult<Layout> {
  const cells = layoutFootprint(piece, x, y, rotation);
  const check = canPlaceCells(layout, cells);
  if (!check.ok) return check;

  if (piece === "slot" || piece === "slotRow5") {
    const slots = [...layout.slots];
    for (const p of cells) {
      slots.push({
        key: newKey("new"),
        label: nextLabel(slots, labelPrefix),
        x: p.x,
        y: p.y,
        facing: rotationDir(rotation),
        isBuffer: false,
        isUnavailable: false,
      });
    }
    return okR({ ...layout, slots });
  }

  const kind = cellKindFor(piece)!;
  const direction = kind === "oneway" ? rotationDir(rotation) : null;
  return okR({ ...layout, cells: [...layout.cells, ...cells.map((p) => ({ ...p, kind, direction }))] });
}

export function findItemAt(layout: Layout, p: Point): LayoutItemRef | null {
  const slot = layout.slots.find((s) => s.x === p.x && s.y === p.y);
  if (slot) return { type: "slot", key: slot.key };
  const cell = layout.cells.find((c) => c.x === p.x && c.y === p.y);
  return cell ? { type: "cell", x: cell.x, y: cell.y } : null;
}

export function getCell(layout: Layout, ref: LayoutItemRef): Cell | undefined {
  return ref.type === "cell" ? layout.cells.find((c) => c.x === ref.x && c.y === ref.y) : undefined;
}

export function getSlot(layout: Layout, ref: LayoutItemRef): SlotDraft | undefined {
  return ref.type === "slot" ? layout.slots.find((s) => s.key === ref.key) : undefined;
}

export function moveLayoutItem(layout: Layout, ref: LayoutItemRef, to: Point): EditResult<Layout> {
  const check = canPlaceCells(layout, [to], ref);
  if (!check.ok) return check;
  if (ref.type === "slot") {
    if (!getSlot(layout, ref)) return no("Item not found.");
    return okR({ ...layout, slots: layout.slots.map((s) => (s.key === ref.key ? { ...s, x: to.x, y: to.y } : s)) });
  }
  if (!getCell(layout, ref)) return no("Item not found.");
  return okR({
    ...layout,
    cells: layout.cells.map((c) => (c.x === ref.x && c.y === ref.y ? { ...c, x: to.x, y: to.y } : c)),
  });
}

/** Rotates a slot's facing or a one-way cell's direction a quarter turn clockwise. */
export function rotateLayoutItem(layout: Layout, ref: LayoutItemRef): EditResult<Layout> {
  if (ref.type === "slot") {
    if (!getSlot(layout, ref)) return no("Item not found.");
    return okR({
      ...layout,
      slots: layout.slots.map((s) => (s.key === ref.key ? { ...s, facing: rotateDir(s.facing) } : s)),
    });
  }
  const cell = getCell(layout, ref);
  if (!cell) return no("Item not found.");
  if (cell.kind !== "oneway") return no("Only slots and one-way lanes can be rotated.");
  return okR({
    ...layout,
    cells: layout.cells.map((c) => (c === cell ? { ...c, direction: rotateDir(c.direction ?? "E") } : c)),
  });
}

export function removeLayoutItem(layout: Layout, ref: LayoutItemRef): Layout {
  return ref.type === "slot"
    ? { ...layout, slots: layout.slots.filter((s) => s.key !== ref.key) }
    : { ...layout, cells: layout.cells.filter((c) => !(c.x === ref.x && c.y === ref.y)) };
}

export function updateSlot(layout: Layout, key: string, patch: Partial<Omit<SlotDraft, "key" | "id">>): Layout {
  return { ...layout, slots: layout.slots.map((s) => (s.key === key ? { ...s, ...patch } : s)) };
}

export function resizeLayout(layout: Layout, width: number, height: number): EditResult<Layout> {
  if (!Number.isInteger(width) || !Number.isInteger(height)) return no("Size must be whole numbers.");
  if (width < LIMITS.minGrid || height < LIMITS.minGrid) return no(`Minimum size is ${LIMITS.minGrid}×${LIMITS.minGrid}.`);
  if (width > LIMITS.maxGridWidth || height > LIMITS.maxGridHeight) {
    return no(`Maximum size is ${LIMITS.maxGridWidth}×${LIMITS.maxGridHeight}.`);
  }
  const outside = [...layout.cells, ...layout.slots].some((p) => !inBounds(p, width, height));
  if (outside) return no("Move or remove items outside the new size first.");
  return okR({ ...layout, width, height });
}

// ---------- drag strokes ----------

/** Every grid cell on the straight line from a to b, both ends included (Bresenham). */
export function cellsOnLine(a: Point, b: Point): Point[] {
  const cells: Point[] = [];
  const dx = Math.abs(b.x - a.x);
  const dy = -Math.abs(b.y - a.y);
  const sx = a.x < b.x ? 1 : -1;
  const sy = a.y < b.y ? 1 : -1;
  let err = dx + dy;
  let { x, y } = a;
  for (;;) {
    cells.push({ x, y });
    if (x === b.x && y === b.y) return cells;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

/**
 * Paints the single-cell form of a piece on each free cell, skipping used or
 * out-of-grid cells. Returns the new layout and how many pieces were placed.
 */
export function paintCells(
  layout: Layout,
  piece: LayoutPiece,
  cells: Point[],
  rotation: number,
  labelPrefix = "A",
): { layout: Layout; placed: number } {
  const single = singleCellPiece(piece);
  let next = layout;
  let placed = 0;
  for (const p of cells) {
    const result = placeLayoutPiece(next, single, p.x, p.y, rotation, labelPrefix);
    if (result.ok) {
      next = result.value;
      placed += 1;
    }
  }
  return { layout: next, placed };
}

/** Removes whatever cell or slot sits at each position. Returns the new layout and how many were removed. */
export function eraseCells(layout: Layout, cells: Point[]): { layout: Layout; removed: number } {
  let next = layout;
  let removed = 0;
  for (const p of cells) {
    const item = findItemAt(next, p);
    if (item) {
      next = removeLayoutItem(next, item);
      removed += 1;
    }
  }
  return { layout: next, removed };
}
