"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { saveLayoutAction } from "@/app/admin/carparks/[id]/layout/actions";
import { Alert, Button } from "@/components/ui";
import { GridLines, LayoutLayers, MapDefs, MapLegend } from "@/components/map/map-svg";
import {
  canPlaceCells,
  cellsOnLine,
  eraseCells,
  findItemAt,
  paintCells,
  getCell,
  getSlot,
  moveLayoutItem,
  placeLayoutPiece,
  removeLayoutItem,
  resizeLayout,
  rotateLayoutItem,
  updateSlot,
  type EditResult,
  type LayoutItemRef,
} from "@/lib/map/edit";
import { LAYOUT_TOOLS, layoutFootprint, rotationDir, singleCellPiece, TOOL_LABELS, type LayoutPiece, type LayoutTool } from "@/lib/map/pieces";
import { LIMITS, type Layout, type Point, type SlotDraft } from "@/lib/map/types";
import { validateLayout } from "@/lib/map/validate";
import type { CarparkLayout } from "@/services/layouts";
import { clientToCell, DIR_ARROW, Ghost, IssueList, isTypingTarget, PaletteButton, SelectionBox, useUnsavedWarning } from "./shared";
import { useHistory } from "./use-history";

const CELL_PX = 34;

type Drag =
  | { source: "palette"; piece: LayoutTool; startX: number; startY: number; moved: boolean; cell: Point | null }
  | { source: "item"; ref: LayoutItemRef; origin: Point; cell: Point | null };

/** A press-and-drag with an armed tool: paints (or erases) every cell the pointer crosses. */
type Stroke = { tool: LayoutTool; start: Point; last: Point; moved: boolean; working: Layout; count: number };

type Status = { tone: "error" | "success"; text: string; conflict?: boolean };

const isMultiCell = (tool: LayoutTool) => tool === "slotRow5" || tool === "roadStrip5";

/** Applies a tool to a run of cells: erases for the eraser, otherwise paints its single-cell piece. */
function strokeCells(layout: Layout, tool: LayoutTool, cells: Point[], rotation: number, prefix: string) {
  if (tool === "eraser") {
    const { layout: next, removed } = eraseCells(layout, cells);
    return { layout: next, count: removed };
  }
  const { layout: next, placed } = paintCells(layout, tool, cells, rotation, prefix);
  return { layout: next, count: placed };
}

const SWATCH: Record<LayoutTool, string> = {
  eraser: "bg-white border border-dashed border-red-500",
  slot: "bg-blue-100 border border-blue-900",
  slotRow5: "bg-blue-100 border border-blue-900",
  road: "bg-slate-600",
  roadStrip5: "bg-slate-600",
  oneway: "bg-slate-600",
  obstacle: "bg-slate-800",
  entrance: "bg-green-600",
  exit: "bg-red-600",
  mall_entrance: "bg-violet-600",
  lift: "bg-sky-600",
  escalator: "bg-teal-600",
};

export function LayoutEditor({ initial }: { initial: CarparkLayout }) {
  const carparkId = initial.carpark.id;
  const history = useHistory<Layout>(initial.layout);
  const layout = history.present;
  const [version, setVersion] = useState(initial.carpark.layoutVersion);
  const [selected, setSelected] = useState<LayoutItemRef | null>(null);
  const [armed, setArmed] = useState<LayoutTool | null>(null);
  const [rotation, setRotation] = useState(2);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [stroke, setStroke] = useState<Stroke | null>(null);
  const [hover, setHover] = useState<Point | null>(null);
  const [prefix, setPrefix] = useState("A");
  const [status, setStatus] = useState<Status | null>(null);
  const [saving, startTransition] = useTransition();
  const svgRef = useRef<SVGSVGElement>(null);

  const validation = useMemo(() => validateLayout(layout), [layout]);
  const unreachable = useMemo(
    () => new Set(validation.warnings.flatMap((w) => (w.code === "unreachable" && w.key ? [w.key] : []))),
    [validation],
  );
  useUnsavedWarning(history.dirty);

  const selectedSlot = selected ? getSlot(layout, selected) : undefined;
  const selectedCell = selected ? getCell(layout, selected) : undefined;
  const hasSelection = Boolean(selectedSlot || selectedCell);

  const toCell = (e: { clientX: number; clientY: number }) =>
    clientToCell(svgRef.current, e.clientX, e.clientY, layout.width, layout.height);

  function apply(result: EditResult<Layout>): Layout | null {
    if (!result.ok) {
      setStatus({ tone: "error", text: result.reason });
      return null;
    }
    setStatus(null);
    history.set(result.value);
    return result.value;
  }

  function place(piece: LayoutPiece, cell: Point) {
    const next = apply(placeLayoutPiece(layout, piece, cell.x, cell.y, rotation, prefix || "A"));
    if (next) setSelected(findItemAt(next, cell));
  }

  function removeSelected() {
    if (!selected || !hasSelection) return;
    history.set(removeLayoutItem(layout, selected));
    setSelected(null);
  }

  function rotateSelected() {
    if (selected && hasSelection) apply(rotateLayoutItem(layout, selected));
  }

  // Keyboard shortcuts.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (isTypingTarget(e.target)) return;
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) history.redo();
        else history.undo();
        setSelected(null);
      } else if (ctrl && e.key.toLowerCase() === "y") {
        e.preventDefault();
        history.redo();
        setSelected(null);
      } else if (e.key === "r" || e.key === "R") {
        if (armed || drag?.source === "palette") setRotation((r) => (r + 1) % 4);
        else rotateSelected();
      } else if (e.key === "Delete" || e.key === "Backspace") {
        removeSelected();
      } else if (e.key === "Escape") {
        setArmed(null);
        setDrag(null);
        setStroke(null);
        setSelected(null);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // While painting, show the stroke's working copy instead of the committed layout.
  const shown = stroke?.working ?? layout;

  /** Cells a tool would affect at a point, and whether it can go there. The eraser always shows red. */
  function toolGhost(tool: LayoutTool, at: Point, single: boolean): { cells: Point[]; valid: boolean } {
    if (tool === "eraser") return { cells: [at], valid: false };
    const piece: LayoutPiece = single ? singleCellPiece(tool) : tool;
    const cells = layoutFootprint(piece, at.x, at.y, rotation);
    return { cells, valid: canPlaceCells(shown, cells).ok };
  }

  // Ghost preview for whatever is being dragged, painted or stamped.
  let ghost: { cells: Point[]; valid: boolean } | null = null;
  if (drag?.source === "palette" && drag.cell) {
    ghost = toolGhost(drag.piece, drag.cell, false);
  } else if (drag?.source === "item" && drag.cell && (drag.cell.x !== drag.origin.x || drag.cell.y !== drag.origin.y)) {
    ghost = { cells: [drag.cell], valid: canPlaceCells(layout, [drag.cell], drag.ref).ok };
  } else if (stroke && hover) {
    ghost = toolGhost(stroke.tool, hover, stroke.moved || !isMultiCell(stroke.tool));
  } else if (!drag && armed && hover) {
    ghost = toolGhost(armed, hover, false);
  }

  function startStroke(tool: LayoutTool, cell: Point) {
    // Rows and strips wait: a plain click places the whole piece, a drag paints single cells.
    const first = isMultiCell(tool) ? { layout, count: 0 } : strokeCells(layout, tool, [cell], rotation, prefix || "A");
    setStroke({ tool, start: cell, last: cell, moved: false, working: first.layout, count: first.count });
  }

  function continueStroke(cell: Point, straight: boolean) {
    if (!stroke) return;
    let target = cell;
    if (straight) {
      const horizontal = Math.abs(cell.x - stroke.start.x) >= Math.abs(cell.y - stroke.start.y);
      target = horizontal ? { x: cell.x, y: stroke.start.y } : { x: stroke.start.x, y: cell.y };
    }
    if (target.x === stroke.last.x && target.y === stroke.last.y) return;
    const result = strokeCells(stroke.working, stroke.tool, cellsOnLine(stroke.last, target), rotation, prefix || "A");
    setStroke({ ...stroke, last: target, moved: true, working: result.layout, count: stroke.count + result.count });
  }

  function finishStroke() {
    if (!stroke) return;
    const { tool, start, moved, working, count } = stroke;
    setStroke(null);
    if (!moved && tool !== "eraser") {
      // Plain click: place exactly as before, including its error message.
      if (isMultiCell(tool) || count === 0) place(tool, start);
      else {
        setStatus(null);
        history.set(working);
        setSelected(findItemAt(working, start));
      }
      return;
    }
    if (working !== layout) {
      history.set(working);
      setSelected(null);
      setStatus(
        count > 0
          ? { tone: "success", text: tool === "eraser" ? `Removed ${count} item${count === 1 ? "" : "s"}.` : `Placed ${count} piece${count === 1 ? "" : "s"}.` }
          : null,
      );
    }
  }

  const selectionPoint = selectedSlot ?? selectedCell;

  function save() {
    startTransition(async () => {
      const result = await saveLayoutAction(carparkId, version, layout);
      if (result.ok) {
        history.reset(result.data.layout);
        setVersion(result.data.carpark.layoutVersion);
        setSelected(null);
        const n = result.data.warnings.length;
        setStatus({ tone: "success", text: n ? `Saved with ${n} warning${n === 1 ? "" : "s"}.` : "Saved." });
      } else {
        setStatus({ tone: "error", text: result.error, conflict: result.conflict });
      }
    });
  }

  return (
    <div className="flex flex-col gap-4 lg:flex-row">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Button type="button" onClick={save} disabled={saving || !history.dirty || validation.errors.length > 0}>
            {saving ? "Saving…" : history.dirty ? "Save layout" : "Saved"}
          </Button>
          <button
            type="button"
            onClick={history.undo}
            disabled={!history.canUndo}
            className="rounded-lg border border-slate-300 px-3 py-2 disabled:opacity-40"
          >
            Undo
          </button>
          <button
            type="button"
            onClick={history.redo}
            disabled={!history.canRedo}
            className="rounded-lg border border-slate-300 px-3 py-2 disabled:opacity-40"
          >
            Redo
          </button>
          <span className="text-slate-500">
            {hover ? `(${hover.x}, ${hover.y})` : ""} · version {version}
            {stroke?.moved ? ` · ${stroke.tool === "eraser" ? "removing" : "placing"} ${stroke.count}` : ""}
          </span>
        </div>
        {status ? (
          <Alert tone={status.tone}>
            {status.text}{" "}
            {status.conflict ? (
              <button type="button" className="underline" onClick={() => window.location.reload()}>
                Reload
              </button>
            ) : null}
          </Alert>
        ) : null}
        <div className="overflow-auto rounded-lg border border-slate-200 bg-white">
          <svg
            ref={svgRef}
            width={layout.width * CELL_PX}
            height={layout.height * CELL_PX}
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            className={`block touch-none select-none ${armed ? "cursor-crosshair" : "cursor-default"}`}
            onPointerDown={(e) => {
              const cell = toCell(e);
              if (!cell) return;
              if (armed) {
                e.currentTarget.setPointerCapture(e.pointerId);
                startStroke(armed, cell);
                return;
              }
              const item = findItemAt(layout, cell);
              setSelected(item);
              if (item) {
                e.currentTarget.setPointerCapture(e.pointerId);
                setDrag({ source: "item", ref: item, origin: cell, cell });
              }
            }}
            onPointerMove={(e) => {
              const cell = toCell(e);
              setHover(cell);
              if (stroke && cell) continueStroke(cell, e.shiftKey);
              if (drag?.source === "item") setDrag({ ...drag, cell });
            }}
            onPointerCancel={() => setStroke(null)}
            onPointerUp={() => {
              if (stroke) {
                finishStroke();
                return;
              }
              if (drag?.source === "item" && drag.cell && (drag.cell.x !== drag.origin.x || drag.cell.y !== drag.origin.y)) {
                const to = drag.cell;
                const next = apply(moveLayoutItem(layout, drag.ref, to));
                if (next && drag.ref.type === "cell") setSelected({ type: "cell", x: to.x, y: to.y });
              }
              if (drag?.source === "item") setDrag(null);
            }}
            onPointerLeave={() => setHover(null)}
          >
            <MapDefs idPrefix="editor" />
            <rect width={layout.width} height={layout.height} fill="#f1f5f9" />
            <LayoutLayers layout={shown} idPrefix="editor" unreachableKeys={stroke ? undefined : unreachable} />
            <GridLines width={layout.width} height={layout.height} />
            {selectionPoint ? <SelectionBox x={selectionPoint.x} y={selectionPoint.y} /> : null}
            {ghost ? <Ghost cells={ghost.cells} valid={ghost.valid} /> : null}
          </svg>
        </div>
        <MapLegend />
        <p className="text-xs text-slate-500">
          Drag a piece onto the grid, or click it once and then click or drag across cells to place many (hold Shift
          for a straight line). Pick the Eraser and drag to clear cells. With nothing picked, drag placed items to move
          them. Keys: R rotate · Delete remove · Esc cancel · Ctrl+Z / Ctrl+Y undo and redo.
        </p>
      </div>

      <aside className="flex w-full shrink-0 flex-col gap-4 lg:w-72">
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-slate-900">Pieces</h2>
          <div className="grid grid-cols-2 gap-2">
            {LAYOUT_TOOLS.map((piece) => (
              <PaletteButton
                key={piece}
                label={TOOL_LABELS[piece]}
                armed={armed === piece}
                swatch={<span className={`inline-block h-4 w-4 shrink-0 rounded-sm ${SWATCH[piece]}`} />}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setDrag({ source: "palette", piece, startX: e.clientX, startY: e.clientY, moved: false, cell: null });
                }}
                onPointerMove={(e) => {
                  if (drag?.source !== "palette") return;
                  const moved = drag.moved || Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 5;
                  setDrag({ ...drag, moved, cell: toCell(e) });
                }}
                onPointerUp={(e) => {
                  if (drag?.source !== "palette") return;
                  const cell = toCell(e);
                  if (cell && drag.moved) {
                    if (drag.piece === "eraser") history.set(eraseCells(layout, [cell]).layout);
                    else place(drag.piece, cell);
                  }
                  else if (!drag.moved) setArmed(armed === piece ? null : piece);
                  setDrag(null);
                }}
                onPointerCancel={() => setDrag(null)}
              />
            ))}
          </div>
          <div className="flex items-center justify-between gap-2 text-sm text-slate-600">
            <span>
              Facing / direction: <strong className="text-slate-900">{DIR_ARROW[rotationDir(rotation)]}</strong>
            </span>
            <button
              type="button"
              className="rounded-lg border border-slate-300 px-2 py-1"
              onClick={() => setRotation((r) => (r + 1) % 4)}
            >
              Rotate (R)
            </button>
          </div>
          <label className="flex items-center justify-between gap-2 text-sm text-slate-600">
            New slot label prefix
            <input
              value={prefix}
              onChange={(e) => setPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3))}
              className="w-16 rounded border border-slate-300 px-2 py-1 text-slate-900"
            />
          </label>
        </section>

        <section className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-white p-3">
          <h2 className="text-sm font-semibold text-slate-900">Selected</h2>
          {selectedSlot ? (
            <SlotPanel
              key={selectedSlot.key}
              slot={selectedSlot}
              onChange={(patch) => history.set(updateSlot(layout, selectedSlot.key, patch))}
              onRotate={rotateSelected}
              onRemove={removeSelected}
            />
          ) : selectedCell ? (
            <div className="flex flex-col gap-2 text-sm">
              <p className="capitalize text-slate-700">
                {selectedCell.kind === "oneway" ? `One-way lane ${DIR_ARROW[selectedCell.direction ?? "E"]}` : selectedCell.kind} at (
                {selectedCell.x}, {selectedCell.y})
              </p>
              <div className="flex gap-2">
                {selectedCell.kind === "oneway" ? (
                  <button type="button" onClick={rotateSelected} className="rounded-lg border border-slate-300 px-3 py-1.5">
                    Rotate
                  </button>
                ) : null}
                <button type="button" onClick={removeSelected} className="rounded-lg border border-slate-300 px-3 py-1.5 text-red-700">
                  Remove
                </button>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500">Click an item on the grid to edit it.</p>
          )}
        </section>

        <SizeForm
          key={`${layout.width}x${layout.height}`}
          width={layout.width}
          height={layout.height}
          onApply={(w, h) => apply(resizeLayout(layout, w, h))}
        />

        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-slate-900">Checks</h2>
          <IssueList errors={validation.errors} warnings={validation.warnings} />
          <p className="text-xs text-slate-500">
            {layout.slots.length} slots · {layout.slots.filter((s) => s.isBuffer).length} buffer ·{" "}
            {layout.slots.filter((s) => s.isUnavailable).length} unavailable
          </p>
        </section>
      </aside>
    </div>
  );
}

function SlotPanel({
  slot,
  onChange,
  onRotate,
  onRemove,
}: {
  slot: SlotDraft;
  onChange: (patch: Partial<SlotDraft>) => void;
  onRotate: () => void;
  onRemove: () => void;
}) {
  const [label, setLabel] = useState(slot.label);
  const commit = () => {
    const trimmed = label.trim();
    if (trimmed && trimmed !== slot.label) onChange({ label: trimmed });
    else setLabel(slot.label);
  };
  return (
    <div className="flex flex-col gap-2 text-sm">
      <label className="flex flex-col gap-1">
        <span className="text-slate-600">Label</span>
        <input
          value={label}
          maxLength={LIMITS.maxLabelLength}
          onChange={(e) => setLabel(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === "Enter" && commit()}
          className="rounded border border-slate-300 px-2 py-1.5 text-slate-900"
        />
      </label>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={slot.isBuffer} onChange={(e) => onChange({ isBuffer: e.target.checked })} />
        Buffer slot (kept for reassignment)
      </label>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={slot.isUnavailable} onChange={(e) => onChange({ isUnavailable: e.target.checked })} />
        Unavailable
      </label>
      <p className="text-slate-600">
        Opens to the road: <strong>{DIR_ARROW[slot.facing]}</strong> at ({slot.x}, {slot.y})
      </p>
      <div className="flex gap-2">
        <button type="button" onClick={onRotate} className="rounded-lg border border-slate-300 px-3 py-1.5">
          Rotate
        </button>
        <button type="button" onClick={onRemove} className="rounded-lg border border-slate-300 px-3 py-1.5 text-red-700">
          Remove
        </button>
      </div>
    </div>
  );
}

function SizeForm({ width, height, onApply }: { width: number; height: number; onApply: (w: number, h: number) => void }) {
  const [w, setW] = useState(String(width));
  const [h, setH] = useState(String(height));
  return (
    <form
      className="flex items-end gap-2 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        onApply(Number(w), Number(h));
      }}
    >
      <label className="flex flex-col gap-1">
        <span className="text-slate-600">Width</span>
        <input
          type="number"
          min={LIMITS.minGrid}
          max={LIMITS.maxGridWidth}
          value={w}
          onChange={(e) => setW(e.target.value)}
          className="w-20 rounded border border-slate-300 px-2 py-1.5"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-slate-600">Height</span>
        <input
          type="number"
          min={LIMITS.minGrid}
          max={LIMITS.maxGridHeight}
          value={h}
          onChange={(e) => setH(e.target.value)}
          className="w-20 rounded border border-slate-300 px-2 py-1.5"
        />
      </label>
      <button type="submit" className="rounded-lg border border-slate-300 px-3 py-1.5">
        Resize
      </button>
    </form>
  );
}
