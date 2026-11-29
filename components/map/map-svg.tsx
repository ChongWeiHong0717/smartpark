// Presentational SVG for carpark layouts. No hooks, so it renders
// on the server for read-only pages and inside client components.
import type { ReactNode } from "react";
import { DELTA, DIRS, isDrivable, pointKey, type Cell, type Dir, type Layout, type Point, type SlotDraft } from "@/lib/map/types";

const COLORS = {
  ground: "#f1f5f9",
  grid: "#cbd5e1",
  road: "#475569",
  marking: "#f8fafc",
  obstacle: "#1e293b",
  entrance: "#16a34a",
  exit: "#dc2626",
  slot: "#dbeafe",
  slotLine: "#1e3a8a",
  buffer: "#fef3c7",
  bufferLine: "#b45309",
  unavailable: "#e2e8f0",
  unavailableLine: "#64748b",
  route: "#f59e0b",
  routeEdge: "#78350f",
  selected: "#f59e0b",
};

const ARROW: Record<Dir, string> = {
  N: "0.5,0.18 0.78,0.6 0.22,0.6",
  E: "0.82,0.5 0.4,0.78 0.4,0.22",
  S: "0.5,0.82 0.22,0.4 0.78,0.4",
  W: "0.18,0.5 0.6,0.22 0.6,0.78",
};

export function GridLines({ width, height }: { width: number; height: number }) {
  const lines: ReactNode[] = [];
  for (let x = 0; x <= width; x++) lines.push(<line key={`v${x}`} x1={x} y1={0} x2={x} y2={height} />);
  for (let y = 0; y <= height; y++) lines.push(<line key={`h${y}`} x1={0} y1={y} x2={width} y2={y} />);
  return (
    <g stroke={COLORS.grid} strokeWidth={0.02} pointerEvents="none">
      {lines}
    </g>
  );
}

/** Defs for slot hatching and the route arrowhead; render once per <svg>. */
export function MapDefs({ idPrefix }: { idPrefix: string }) {
  return (
    <defs>
      <marker
        id={`${idPrefix}-route-head`}
        viewBox="0 0 10 10"
        refX={5}
        refY={5}
        markerWidth={3}
        markerHeight={3}
        orient="auto-start-reverse"
      >
        <path d="M0,0 L10,5 L0,10 z" fill={COLORS.route} stroke={COLORS.routeEdge} strokeWidth={1} />
      </marker>
      <pattern id={`${idPrefix}-hatch`} width={0.25} height={0.25} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1={0} y1={0} x2={0} y2={0.25} stroke={COLORS.unavailableLine} strokeWidth={0.06} />
      </pattern>
    </defs>
  );
}

function CellShape({ cell, neighbours }: { cell: Cell; neighbours: Set<string> }) {
  const { x, y } = cell;
  if (cell.kind === "obstacle") {
    return <rect x={x + 0.04} y={y + 0.04} width={0.92} height={0.92} rx={0.08} fill={COLORS.obstacle} />;
  }
  const fill = cell.kind === "entrance" ? COLORS.entrance : cell.kind === "exit" ? COLORS.exit : COLORS.road;
  return (
    <g>
      <rect x={x} y={y} width={1} height={1} fill={fill} />
      {cell.kind === "road" &&
        DIRS.filter((d) => neighbours.has(pointKey({ x: x + DELTA[d].x, y: y + DELTA[d].y }))).map((d) => (
          <line
            key={d}
            x1={x + 0.5}
            y1={y + 0.5}
            x2={x + 0.5 + DELTA[d].x * 0.5}
            y2={y + 0.5 + DELTA[d].y * 0.5}
            stroke={COLORS.marking}
            strokeWidth={0.05}
            strokeDasharray="0.12 0.1"
          />
        ))}
      {cell.kind === "oneway" && cell.direction ? (
        <polygon points={ARROW[cell.direction]} transform={`translate(${x} ${y})`} fill={COLORS.marking} />
      ) : null}
      {cell.kind === "entrance" || cell.kind === "exit" ? (
        <g pointerEvents="none">
          <rect x={x + 0.1} y={y + 0.1} width={0.8} height={0.12} rx={0.04} fill="#fff" />
          <rect x={x + 0.1} y={y + 0.1} width={0.2} height={0.12} fill={cell.kind === "entrance" ? "#facc15" : "#1e293b"} />
          <rect x={x + 0.5} y={y + 0.1} width={0.2} height={0.12} fill={cell.kind === "entrance" ? "#facc15" : "#1e293b"} />
        </g>
      ) : null}
      {cell.kind === "entrance" || cell.kind === "exit" ? (
        <text
          x={x + 0.5}
          y={y + 0.6}
          fontSize={0.28}
          fontWeight={700}
          fill="#fff"
          textAnchor="middle"
          dominantBaseline="central"
          pointerEvents="none"
        >
          {cell.kind === "entrance" ? "IN" : "OUT"}
        </text>
      ) : null}
    </g>
  );
}

function SlotShape({
  slot,
  idPrefix,
  unreachable,
  selected = false,
}: {
  slot: SlotDraft;
  idPrefix: string;
  unreachable: boolean;
  selected?: boolean;
}) {
  const { x, y, facing } = slot;
  const fill = slot.isUnavailable ? `url(#${idPrefix}-hatch)` : slot.isBuffer ? COLORS.buffer : COLORS.slot;
  const line = slot.isUnavailable ? COLORS.unavailableLine : slot.isBuffer ? COLORS.bufferLine : COLORS.slotLine;
  // Bay lines on every side except the one that opens to the road.
  const sides: Record<Dir, [number, number, number, number]> = {
    N: [x, y, x + 1, y],
    E: [x + 1, y, x + 1, y + 1],
    S: [x, y + 1, x + 1, y + 1],
    W: [x, y, x, y + 1],
  };
  const fontSize = Math.min(0.3, 1.5 / Math.max(slot.label.length, 1));
  return (
    <g>
      {slot.isUnavailable ? <rect x={x} y={y} width={1} height={1} fill={COLORS.unavailable} /> : null}
      <rect x={x} y={y} width={1} height={1} fill={fill} />
      {DIRS.filter((d) => d !== facing).map((d) => {
        const [x1, y1, x2, y2] = sides[d];
        return (
          <line
            key={d}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={line}
            strokeWidth={0.07}
            strokeDasharray={slot.isBuffer ? "0.15 0.08" : undefined}
          />
        );
      })}
      <text
        x={x + 0.5}
        y={y + 0.5}
        fontSize={fontSize}
        fontWeight={600}
        fill={line}
        textAnchor="middle"
        dominantBaseline="central"
        pointerEvents="none"
      >
        {slot.label}
      </text>
      {unreachable ? (
        <rect x={x + 0.05} y={y + 0.05} width={0.9} height={0.9} fill="none" stroke="#dc2626" strokeWidth={0.08} />
      ) : null}
      {selected ? (
        <rect x={x + 0.06} y={y + 0.06} width={0.88} height={0.88} rx={0.08} fill="none" stroke={COLORS.selected} strokeWidth={0.12} />
      ) : null}
    </g>
  );
}

/** Route through cell centres from the entry gate to a slot. */
export function RouteLayer({ route, idPrefix }: { route: Point[]; idPrefix: string }) {
  if (route.length < 2) return null;
  const points = route.map((p) => `${p.x + 0.5},${p.y + 0.5}`).join(" ");
  const start = route[0]!;
  return (
    <g pointerEvents="none" strokeLinecap="round" strokeLinejoin="round" fill="none">
      <polyline points={points} stroke={COLORS.routeEdge} strokeWidth={0.3} opacity={0.5} />
      <polyline points={points} stroke={COLORS.route} strokeWidth={0.18} markerEnd={`url(#${idPrefix}-route-head)`} />
      <circle cx={start.x + 0.5} cy={start.y + 0.5} r={0.18} fill="#fff" stroke={COLORS.routeEdge} strokeWidth={0.06} />
    </g>
  );
}

/** All layout shapes as an SVG group (no <svg> wrapper). */
export function LayoutLayers({
  layout,
  idPrefix,
  unreachableKeys,
  selectedKey,
}: {
  layout: Layout;
  idPrefix: string;
  unreachableKeys?: Set<string>;
  selectedKey?: string | null;
}) {
  const drivable = new Set(layout.cells.filter((c) => isDrivable(c.kind)).map(pointKey));
  return (
    <g>
      {layout.cells.map((c) => (
        <CellShape key={`c${c.x},${c.y}`} cell={c} neighbours={drivable} />
      ))}
      {layout.slots.map((s) => (
        <SlotShape
          key={s.key}
          slot={s}
          idPrefix={idPrefix}
          unreachable={unreachableKeys?.has(s.key) ?? false}
          selected={s.key === selectedKey}
        />
      ))}
    </g>
  );
}

/** Read-only carpark map, optionally with a route and clickable slots. */
export function CarparkMapSvg({
  layout,
  title,
  idPrefix = "map",
  route,
  selectedKey,
  onSlotSelect,
  slotLabel,
}: {
  layout: Layout;
  title: string;
  idPrefix?: string;
  route?: Point[] | null;
  selectedKey?: string | null;
  /** When set, each slot becomes a keyboard-reachable button. Client components only. */
  onSlotSelect?: (slotKey: string) => void;
  slotLabel?: (slot: SlotDraft) => string;
}) {
  return (
    <svg
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      className="h-auto w-full rounded-lg border border-slate-200"
      role="img"
      aria-label={title}
    >
      <MapDefs idPrefix={idPrefix} />
      <rect width={layout.width} height={layout.height} fill={COLORS.ground} />
      <LayoutLayers layout={layout} idPrefix={idPrefix} selectedKey={selectedKey} />
      {route ? <RouteLayer route={route} idPrefix={idPrefix} /> : null}
      {onSlotSelect
        ? layout.slots.map((s) => (
            <rect
              key={`hit-${s.key}`}
              x={s.x}
              y={s.y}
              width={1}
              height={1}
              fill="transparent"
              role="button"
              tabIndex={0}
              aria-label={slotLabel ? slotLabel(s) : `Slot ${s.label}`}
              aria-pressed={s.key === selectedKey}
              className="cursor-pointer outline-none focus-visible:stroke-blue-600 focus-visible:[stroke-width:0.1]"
              onClick={() => onSlotSelect(s.key)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSlotSelect(s.key);
                }
              }}
            />
          ))
        : null}
    </svg>
  );
}

export function MapLegend({ showRoute = false }: { showRoute?: boolean } = {}) {
  const items: [string, ReactNode][] = [
    ["Entry gate (boom gate)", <span key="e" className="inline-block h-3 w-3 rounded-sm bg-green-600" />],
    ["Exit gate", <span key="x" className="inline-block h-3 w-3 rounded-sm bg-red-600" />],
    ["Road", <span key="r" className="inline-block h-3 w-3 rounded-sm bg-slate-600" />],
    ["Slot", <span key="s" className="inline-block h-3 w-3 rounded-sm border border-blue-900 bg-blue-100" />],
    ["Buffer slot", <span key="b" className="inline-block h-3 w-3 rounded-sm border border-dashed border-amber-700 bg-amber-100" />],
    ["Unavailable", <span key="u" className="inline-block h-3 w-3 rounded-sm border border-slate-500 bg-slate-300" />],
    ["Obstacle", <span key="o" className="inline-block h-3 w-3 rounded-sm bg-slate-800" />],
  ];
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
      {items.map(([label, swatch]) => (
        <li key={label} className="flex items-center gap-1.5">
          {swatch}
          {label}
        </li>
      ))}
      <li className="flex items-center gap-1.5">
        <span className="font-bold text-slate-700">▶</span> One-way lane
      </li>
      {showRoute ? (
        <li className="flex items-center gap-1.5">
          <span className="inline-block h-1 w-4 rounded-full bg-amber-500" /> Route
        </li>
      ) : null}
    </ul>
  );
}
