"use client";

import { useEffect, type ReactNode } from "react";
import type { Point } from "@/lib/map/types";
import type { Issue } from "@/lib/map/validate";

/** Converts a pointer position to the grid cell under it, or null when outside the grid. */
export function clientToCell(svg: SVGSVGElement | null, clientX: number, clientY: number, width: number, height: number): Point | null {
  const ctm = svg?.getScreenCTM();
  if (!svg || !ctm) return null;
  const pt = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
  const x = Math.floor(pt.x);
  const y = Math.floor(pt.y);
  return x >= 0 && y >= 0 && x < width && y < height ? { x, y } : null;
}

export function isTypingTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
}

/** Warns before leaving the page with unsaved changes. */
export function useUnsavedWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);
}

/** Translucent cells showing where a dragged piece would land. */
export function Ghost({ cells, valid }: { cells: Point[]; valid: boolean }) {
  return (
    <g pointerEvents="none">
      {cells.map((c) => (
        <rect
          key={`${c.x},${c.y}`}
          x={c.x + 0.03}
          y={c.y + 0.03}
          width={0.94}
          height={0.94}
          style={{ fill: valid ? "#22c55e" : "#ef4444", stroke: valid ? "#15803d" : "#b91c1c" }}
          fillOpacity={0.45}
          
          strokeWidth={0.05}
        />
      ))}
    </g>
  );
}

export function SelectionBox({ x, y, w = 1, h = 1 }: { x: number; y: number; w?: number; h?: number }) {
  return (
    <rect
      x={x - 0.04}
      y={y - 0.04}
      width={w + 0.08}
      height={h + 0.08}
      fill="none"
      style={{ stroke: "#facc15" }}
      strokeWidth={0.1}
      pointerEvents="none"
    />
  );
}

export function PaletteButton({
  label,
  armed,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  swatch,
}: {
  label: string;
  armed: boolean;
  swatch: ReactNode;
  onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => void;
  onPointerMove: (e: React.PointerEvent<HTMLButtonElement>) => void;
  onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => void;
  onPointerCancel: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={armed}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      className={`flex touch-none select-none items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-sm ${
        armed ? "border-accent bg-accent-soft text-accent-text" : "border-line-strong bg-surface text-fg hover:bg-surface-2"
      }`}
    >
      {swatch}
      {label}
    </button>
  );
}

export function IssueList({ errors, warnings }: { errors: Issue[]; warnings: Issue[] }) {
  if (errors.length === 0 && warnings.length === 0) {
    return <p className="text-sm text-success">No problems found.</p>;
  }
  return (
    <ul className="flex max-h-48 flex-col gap-1 overflow-y-auto text-sm">
      {errors.map((i, n) => (
        <li key={`e${n}`} className="text-danger">
          ✕ {i.message}
        </li>
      ))}
      {warnings.map((i, n) => (
        <li key={`w${n}`} className="text-warning">
          ! {i.message}
        </li>
      ))}
    </ul>
  );
}

export const DIR_ARROW = { N: "↑", E: "→", S: "↓", W: "←" } as const;
