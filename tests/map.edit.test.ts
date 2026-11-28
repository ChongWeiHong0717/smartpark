import { describe, expect, it } from "vitest";
import {
  cellsOnLine,
  eraseCells,
  findItemAt,
  paintCells,
  moveLayoutItem,
  nextLabel,
  placeLayoutPiece,
  resizeLayout,
  rotateLayoutItem,
} from "@/lib/map/edit";
import type { Layout } from "@/lib/map/types";

const empty = (): Layout => ({ width: 10, height: 6, cells: [], slots: [] });

function unwrap<T>(r: { ok: true; value: T } | { ok: false; reason: string }): T {
  if (!r.ok) throw new Error(r.reason);
  return r.value;
}

describe("layout editing", () => {
  it("places a slot row as five labelled slots facing the chosen way", () => {
    const layout = unwrap(placeLayoutPiece(empty(), "slotRow5", 1, 1, 2)); // rotation 2 = facing S
    expect(layout.slots.map((s) => [s.x, s.y, s.label, s.facing])).toEqual([
      [1, 1, "A-01", "S"],
      [2, 1, "A-02", "S"],
      [3, 1, "A-03", "S"],
      [4, 1, "A-04", "S"],
      [5, 1, "A-05", "S"],
    ]);
  });

  it("places a slot row vertically when it faces east or west", () => {
    const layout = unwrap(placeLayoutPiece(empty(), "slotRow5", 0, 0, 1));
    expect(layout.slots.map((s) => [s.x, s.y])).toEqual([[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]]);
  });

  it("places road strips horizontally or vertically", () => {
    const h = unwrap(placeLayoutPiece(empty(), "roadStrip5", 0, 0, 0));
    expect(h.cells.map((c) => c.x)).toEqual([0, 1, 2, 3, 4]);
    const v = unwrap(placeLayoutPiece(empty(), "roadStrip5", 0, 0, 1));
    expect(v.cells.map((c) => c.y)).toEqual([0, 1, 2, 3, 4]);
  });

  it("rejects overlaps and placements outside the grid", () => {
    const layout = unwrap(placeLayoutPiece(empty(), "road", 2, 2, 0));
    expect(placeLayoutPiece(layout, "slot", 2, 2, 0)).toEqual({ ok: false, reason: "That space is already used." });
    expect(placeLayoutPiece(layout, "roadStrip5", 7, 0, 0).ok).toBe(false);
    expect(placeLayoutPiece(layout, "slot", -1, 0, 0).ok).toBe(false);
  });

  it("gives new slots the smallest unused label", () => {
    expect(nextLabel([{ label: "A-01" }, { label: "a-03" }])).toBe("A-02");
    expect(nextLabel([], "B")).toBe("B-01");
  });

  it("stores the one-way direction from the rotation", () => {
    const layout = unwrap(placeLayoutPiece(empty(), "oneway", 0, 0, 3));
    expect(layout.cells[0]).toMatchObject({ kind: "oneway", direction: "W" });
  });

  it("moves an item only to a free cell", () => {
    let layout = unwrap(placeLayoutPiece(empty(), "slot", 0, 0, 0));
    layout = unwrap(placeLayoutPiece(layout, "road", 1, 0, 0));
    const slot = findItemAt(layout, { x: 0, y: 0 })!;
    expect(moveLayoutItem(layout, slot, { x: 1, y: 0 }).ok).toBe(false);
    const moved = unwrap(moveLayoutItem(layout, slot, { x: 3, y: 3 }));
    expect(moved.slots[0]).toMatchObject({ x: 3, y: 3 });
  });

  it("rotates slots and one-way lanes but not plain roads", () => {
    let layout = unwrap(placeLayoutPiece(empty(), "slot", 0, 0, 0));
    layout = unwrap(placeLayoutPiece(layout, "road", 1, 0, 0));
    layout = unwrap(rotateLayoutItem(layout, findItemAt(layout, { x: 0, y: 0 })!));
    expect(layout.slots[0]!.facing).toBe("E");
    expect(rotateLayoutItem(layout, findItemAt(layout, { x: 1, y: 0 })!).ok).toBe(false);
  });

  it("refuses to shrink the grid below occupied cells", () => {
    const layout = unwrap(placeLayoutPiece(empty(), "road", 9, 5, 0));
    expect(resizeLayout(layout, 8, 6).ok).toBe(false);
    expect(resizeLayout(layout, 4, 6).ok).toBe(false);
    expect(unwrap(resizeLayout(layout, 12, 8))).toMatchObject({ width: 12, height: 8 });
  });
});


describe("drag strokes", () => {
  it("lists every cell on a line, both ends included, without gaps", () => {
    expect(cellsOnLine({ x: 1, y: 2 }, { x: 4, y: 2 })).toEqual([
      { x: 1, y: 2 },
      { x: 2, y: 2 },
      { x: 3, y: 2 },
      { x: 4, y: 2 },
    ]);
    expect(cellsOnLine({ x: 0, y: 3 }, { x: 0, y: 0 }).map((p) => p.y)).toEqual([3, 2, 1, 0]);
    expect(cellsOnLine({ x: 2, y: 2 }, { x: 2, y: 2 })).toEqual([{ x: 2, y: 2 }]);
    const diagonal = cellsOnLine({ x: 0, y: 0 }, { x: 5, y: 2 });
    expect(diagonal[0]).toEqual({ x: 0, y: 0 });
    expect(diagonal.at(-1)).toEqual({ x: 5, y: 2 });
    for (let i = 1; i < diagonal.length; i++) {
      // Each step moves at most one cell in each direction.
      expect(Math.abs(diagonal[i]!.x - diagonal[i - 1]!.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(diagonal[i]!.y - diagonal[i - 1]!.y)).toBeLessThanOrEqual(1);
    }
  });

  it("paints slots along a stroke with sequential labels and one facing", () => {
    const start = empty();
    const { layout, placed } = paintCells(start, "slot", cellsOnLine({ x: 0, y: 1 }, { x: 3, y: 1 }), 2);
    expect(placed).toBe(4);
    expect(layout.slots.map((s) => [s.x, s.label, s.facing])).toEqual([
      [0, "A-01", "S"],
      [1, "A-02", "S"],
      [2, "A-03", "S"],
      [3, "A-04", "S"],
    ]);
    expect(start.slots).toHaveLength(0); // input untouched
  });

  it("skips used and out-of-grid cells", () => {
    const withRoad = unwrap(placeLayoutPiece(empty(), "road", 2, 0, 0));
    const { layout, placed } = paintCells(withRoad, "road", cellsOnLine({ x: 0, y: 0 }, { x: 12, y: 0 }), 0);
    expect(placed).toBe(9); // x 0..9 minus the existing road at x=2
    expect(layout.cells).toHaveLength(10);
  });

  it("paints single cells when dragging rows and strips", () => {
    const strip = paintCells(empty(), "roadStrip5", [{ x: 0, y: 0 }, { x: 0, y: 1 }], 0);
    expect(strip.layout.cells.map((c) => [c.x, c.y, c.kind])).toEqual([
      [0, 0, "road"],
      [0, 1, "road"],
    ]);
    const row = paintCells(empty(), "slotRow5", [{ x: 3, y: 3 }], 1);
    expect(row.layout.slots).toHaveLength(1);
    expect(row.layout.slots[0]!.facing).toBe("E");
  });

  it("erases cells and slots and ignores empty cells", () => {
    let layout = paintCells(empty(), "road", cellsOnLine({ x: 0, y: 0 }, { x: 4, y: 0 }), 0).layout;
    layout = paintCells(layout, "slot", [{ x: 0, y: 1 }], 0).layout;
    const { layout: erased, removed } = eraseCells(layout, [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: 8, y: 5 }]);
    expect(removed).toBe(2);
    expect(erased.cells).toHaveLength(4);
    expect(erased.slots).toHaveLength(0);
  });
});
