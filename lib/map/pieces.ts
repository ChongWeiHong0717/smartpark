import { DIRS, type CellKind, type Dir, type Point } from "./types";

// Pieces in the carpark-layout palette. Strips and rows expand into single cells when placed.
export const LAYOUT_PIECES = [
  "slot",
  "slotRow5",
  "road",
  "roadStrip5",
  "oneway",
  "obstacle",
  "entrance",
  "exit",
  "mall_entrance",
  "lift",
  "escalator",
] as const;
export type LayoutPiece = (typeof LAYOUT_PIECES)[number];


export const PIECE_LABELS: Record<LayoutPiece, string> = {
  slot: "Slot",
  slotRow5: "Slot row ×5",
  road: "Road",
  roadStrip5: "Road strip ×5",
  oneway: "One-way",
  obstacle: "Obstacle",
  entrance: "Entry gate",
  exit: "Exit gate",
  mall_entrance: "Mall entrance",
  lift: "Lift",
  escalator: "Escalator",
};

/** Rotation is 0-3 quarter turns; it maps to a direction (N, E, S, W). */
export function rotationDir(rotation: number): Dir {
  return DIRS[((rotation % 4) + 4) % 4]!;
}

export function isRotatable(piece: LayoutPiece): boolean {
  return piece === "slot" || piece === "slotRow5" || piece === "roadStrip5" || piece === "oneway";
}

/**
 * Cells covered by a layout piece anchored at (x, y).
 * A slot row runs across its facing direction (facing N/S -> horizontal row);
 * a road strip is horizontal at even rotations and vertical at odd ones.
 */
export function layoutFootprint(piece: LayoutPiece, x: number, y: number, rotation: number): Point[] {
  const horizontal =
    piece === "slotRow5" ? ["N", "S"].includes(rotationDir(rotation)) : piece === "roadStrip5" ? rotation % 2 === 0 : true;
  const length = piece === "slotRow5" || piece === "roadStrip5" ? 5 : 1;
  return Array.from({ length }, (_, i) => (horizontal ? { x: x + i, y } : { x, y: y + i }));
}


/** Cell kind a single-cell layout piece paints. Slots are not cells. */
export function cellKindFor(piece: LayoutPiece): CellKind | null {
  switch (piece) {
    case "road":
    case "roadStrip5":
      return "road";
    case "oneway":
    case "obstacle":
    case "entrance":
    case "exit":
    case "mall_entrance":
    case "lift":
    case "escalator":
      return piece;
    default:
      return null;
  }
}

/** Palette entries: every piece plus the eraser tool. */
export type LayoutTool = LayoutPiece | "eraser";
export const LAYOUT_TOOLS: readonly LayoutTool[] = [...LAYOUT_PIECES, "eraser"];
export const TOOL_LABELS: Record<LayoutTool, string> = { ...PIECE_LABELS, eraser: "Eraser" };

/** The single-cell piece a drag stroke paints: rows and strips paint one cell at a time. */
export function singleCellPiece(piece: LayoutPiece): LayoutPiece {
  if (piece === "slotRow5") return "slot";
  if (piece === "roadStrip5") return "road";
  return piece;
}
