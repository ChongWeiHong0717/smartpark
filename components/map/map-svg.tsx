// Presentational SVG for carpark layouts. No hooks, so it renders
// on the server for read-only pages and inside client components.
import type { ReactNode } from "react";
import {
  DELTA,
  DIRS,
  isDrivable,
  isPedestrian,
  pointKey,
  type Cell,
  type Dir,
  type Layout,
  type PedestrianKind,
  type Point,
  type SlotDraft,
} from "@/lib/map/types";
import type { SlotStatus } from "@/lib/booking/occupancy";

const COLORS = {
  ground: "var(--map-floor)",
  grid: "var(--map-grid)",
  road: "var(--map-wall)",
  marking: "var(--map-road)",
  obstacle: "var(--map-ink)",
  entrance: "var(--map-entry)",
  exit: "var(--map-exit)",
  slot: "var(--map-slot)",
  slotLine: "var(--map-slot-ink)",
  buffer: "var(--map-buffer)",
  bufferLine: "var(--map-buffer-ink)",
  unavailable: "var(--map-off)",
  unavailableLine: "var(--map-off-ink)",
  route: "var(--map-route)",
  routeEdge: "var(--map-route-ink)",
  selected: "var(--map-route)",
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
    <g style={{ stroke: COLORS.grid }} strokeWidth={0.02} pointerEvents="none">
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
        <path d="M0,0 L10,5 L0,10 z" style={{ fill: COLORS.route, stroke: COLORS.routeEdge }} strokeWidth={1} />
      </marker>
      <pattern id={`${idPrefix}-hatch`} width={0.25} height={0.25} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1={0} y1={0} x2={0} y2={0.25} style={{ stroke: COLORS.unavailableLine }} strokeWidth={0.06} />
      </pattern>
    </defs>
  );
}

export const PEDESTRIAN_STYLE: Record<PedestrianKind, { fill: string; title: string }> = {
  mall_entrance: { fill: "var(--map-mall)", title: "Mall entrance" },
  lift: { fill: "var(--map-lift)", title: "Lift" },
  escalator: { fill: "var(--map-escalator)", title: "Escalator" },
};

/** Icon for a walk-in access point, drawn in a unit cell at (0, 0). */
function PedestrianIcon({ kind }: { kind: PedestrianKind }) {
  if (kind === "mall_entrance") {
    // A door with a handle.
    return (
      <g fill="none" style={{ stroke: "var(--map-icon)" }} strokeWidth={0.07} strokeLinejoin="round">
        <rect x={0.3} y={0.2} width={0.4} height={0.62} rx={0.03} />
        <circle cx={0.6} cy={0.53} r={0.035} style={{ fill: "var(--map-icon)" }} stroke="none" />
        <line x1={0.2} y1={0.82} x2={0.8} y2={0.82} />
      </g>
    );
  }
  if (kind === "lift") {
    // Up and down call arrows.
    return (
      <g style={{ fill: "var(--map-icon)" }}>
        <polygon points="0.5,0.16 0.72,0.42 0.28,0.42" />
        <polygon points="0.5,0.84 0.28,0.58 0.72,0.58" />
      </g>
    );
  }
  // Escalator: rising steps between two rails.
  return (
    <g fill="none" style={{ stroke: "var(--map-icon)" }} strokeWidth={0.07} strokeLinejoin="round" strokeLinecap="round">
      <polyline points="0.18,0.8 0.36,0.8 0.36,0.64 0.52,0.64 0.52,0.48 0.68,0.48 0.68,0.32 0.84,0.32" />
      <line x1={0.18} y1={0.62} x2={0.7} y2={0.18} />
    </g>
  );
}

function CellShape({ cell, neighbours }: { cell: Cell; neighbours: Set<string> }) {
  const { x, y } = cell;
  if (isPedestrian(cell.kind)) {
    const style = PEDESTRIAN_STYLE[cell.kind];
    return (
      <g>
        <title>{style.title}</title>
        <rect x={x + 0.04} y={y + 0.04} width={0.92} height={0.92} rx={0.18} style={{ fill: style.fill }} />
        <g transform={`translate(${x} ${y})`} pointerEvents="none">
          <PedestrianIcon kind={cell.kind} />
        </g>
      </g>
    );
  }
  if (cell.kind === "obstacle") {
    return <rect x={x + 0.04} y={y + 0.04} width={0.92} height={0.92} rx={0.08} style={{ fill: COLORS.obstacle }} />;
  }
  const fill = cell.kind === "entrance" ? COLORS.entrance : cell.kind === "exit" ? COLORS.exit : COLORS.road;
  return (
    <g>
      <rect x={x} y={y} width={1} height={1} style={{ fill: fill }} />
      {cell.kind === "road" &&
        DIRS.filter((d) => neighbours.has(pointKey({ x: x + DELTA[d].x, y: y + DELTA[d].y }))).map((d) => (
          <line
            key={d}
            x1={x + 0.5}
            y1={y + 0.5}
            x2={x + 0.5 + DELTA[d].x * 0.5}
            y2={y + 0.5 + DELTA[d].y * 0.5}
            style={{ stroke: COLORS.marking }}
            strokeWidth={0.05}
            strokeDasharray="0.12 0.1"
          />
        ))}
      {cell.kind === "oneway" && cell.direction ? (
        <polygon points={ARROW[cell.direction]} transform={`translate(${x} ${y})`} style={{ fill: COLORS.marking }} />
      ) : null}
      {cell.kind === "entrance" || cell.kind === "exit" ? (
        <g pointerEvents="none">
          <rect x={x + 0.1} y={y + 0.1} width={0.8} height={0.12} rx={0.04} style={{ fill: "var(--map-icon)" }} />
          <rect x={x + 0.1} y={y + 0.1} width={0.2} height={0.12} style={{ fill: cell.kind === "entrance" ? "var(--map-car)" : "var(--map-ink)" }} />
          <rect x={x + 0.5} y={y + 0.1} width={0.2} height={0.12} style={{ fill: cell.kind === "entrance" ? "var(--map-car)" : "var(--map-ink)" }} />
        </g>
      ) : null}
      {cell.kind === "entrance" || cell.kind === "exit" ? (
        <text
          x={x + 0.5}
          y={y + 0.6}
          fontSize={0.28}
          fontWeight={700}
          style={{ fill: "var(--map-icon)" }}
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

/** Live status tints (fill, line). Unavailable slots keep their hatching. */
const STATUS_COLORS: Record<Exclude<SlotStatus, "unavailable">, [string, string]> = {
  available: ["var(--map-free)", "var(--map-free-ink)"],
  reserved: ["var(--map-reserved)", "var(--map-reserved-ink)"],
  occupied: ["var(--map-occupied)", "var(--map-occupied-ink)"],
};

function SlotShape({
  slot,
  idPrefix,
  unreachable,
  selected = false,
  status,
}: {
  slot: SlotDraft;
  idPrefix: string;
  unreachable: boolean;
  selected?: boolean;
  status?: SlotStatus;
}) {
  const { x, y, facing } = slot;
  const tint = status && status !== "unavailable" && !slot.isUnavailable ? STATUS_COLORS[status] : null;
  const fill = slot.isUnavailable ? `url(#${idPrefix}-hatch)` : tint ? tint[0] : slot.isBuffer ? COLORS.buffer : COLORS.slot;
  const line = slot.isUnavailable ? COLORS.unavailableLine : tint ? tint[1] : slot.isBuffer ? COLORS.bufferLine : COLORS.slotLine;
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
      {slot.isUnavailable ? <rect x={x} y={y} width={1} height={1} style={{ fill: COLORS.unavailable }} /> : null}
      <rect x={x} y={y} width={1} height={1} style={{ fill: fill }} />
      {DIRS.filter((d) => d !== facing).map((d) => {
        const [x1, y1, x2, y2] = sides[d];
        return (
          <line
            key={d}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            style={{ stroke: line }}
            strokeWidth={0.07}
            strokeDasharray={slot.isBuffer ? "0.15 0.08" : undefined}
          />
        );
      })}
      {status === "occupied" ? (
        // A small car above the label.
        <g pointerEvents="none" style={{ fill: line }}>
          <rect x={x + 0.3} y={y + 0.14} width={0.4} height={0.16} rx={0.05} />
          <rect x={x + 0.38} y={y + 0.08} width={0.24} height={0.1} rx={0.04} />
        </g>
      ) : null}
      <text
        x={x + 0.5}
        y={status === "occupied" ? y + 0.6 : y + 0.5}
        fontSize={fontSize}
        fontWeight={600}
        style={{ fill: line }}
        textAnchor="middle"
        dominantBaseline="central"
        pointerEvents="none"
      >
        {slot.label}
      </text>
      {unreachable ? (
        <rect x={x + 0.05} y={y + 0.05} width={0.9} height={0.9} fill="none" style={{ stroke: "var(--map-exit)" }} strokeWidth={0.08} />
      ) : null}
      {selected ? (
        <rect x={x + 0.06} y={y + 0.06} width={0.88} height={0.88} rx={0.08} fill="none" style={{ stroke: COLORS.selected }} strokeWidth={0.12} />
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
      <polyline points={points} style={{ stroke: COLORS.routeEdge }} strokeWidth={0.3} opacity={0.5} />
      <polyline points={points} style={{ stroke: COLORS.route }} strokeWidth={0.18} markerEnd={`url(#${idPrefix}-route-head)`} />
      <circle cx={start.x + 0.5} cy={start.y + 0.5} r={0.18} style={{ fill: "var(--map-icon)", stroke: COLORS.routeEdge }} strokeWidth={0.06} />
    </g>
  );
}

/** Walking path from a slot to the nearest mall entrance, lift or escalator, as a dashed line. */
export function WalkLayer({ path }: { path: Point[] }) {
  if (path.length < 2) return null;
  const points = path.map((p) => `${p.x + 0.5},${p.y + 0.5}`).join(" ");
  return (
    <polyline
      points={points}
      fill="none"
      style={{ stroke: "var(--map-mall)" }}
      strokeWidth={0.12}
      strokeDasharray="0.2 0.14"
      strokeLinecap="round"
      strokeLinejoin="round"
      pointerEvents="none"
    />
  );
}

/** All layout shapes as an SVG group (no <svg> wrapper). */
export function LayoutLayers({
  layout,
  idPrefix,
  unreachableKeys,
  selectedKey,
  slotStatus,
}: {
  layout: Layout;
  idPrefix: string;
  unreachableKeys?: Set<string>;
  selectedKey?: string | null;
  slotStatus?: Record<string, SlotStatus>;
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
          status={slotStatus?.[s.key]}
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
  walkPath,
  selectedKey,
  onSlotSelect,
  slotLabel,
  slotStatus,
}: {
  /** Live status per slot key; colours the slots when given. */
  slotStatus?: Record<string, SlotStatus>;
  layout: Layout;
  title: string;
  idPrefix?: string;
  route?: Point[] | null;
  /** Walking path from the slot to the nearest walk-in entrance. */
  walkPath?: Point[] | null;
  selectedKey?: string | null;
  /** When set, each slot becomes a keyboard-reachable button. Client components only. */
  onSlotSelect?: (slotKey: string) => void;
  slotLabel?: (slot: SlotDraft) => string;
}) {
  return (
    <svg
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      className="h-auto w-full rounded-lg border border-line"
      role="img"
      aria-label={title}
    >
      <MapDefs idPrefix={idPrefix} />
      <rect width={layout.width} height={layout.height} style={{ fill: COLORS.ground }} />
      <LayoutLayers layout={layout} idPrefix={idPrefix} selectedKey={selectedKey} slotStatus={slotStatus} />
      {walkPath ? <WalkLayer path={walkPath} /> : null}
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

export function MapLegend({
  showRoute = false,
  showWalk = false,
  showStatus = false,
}: { showRoute?: boolean; showWalk?: boolean; showStatus?: boolean } = {}) {
  const slotItems: [string, ReactNode][] = showStatus
    ? [
        ["Free now", <span key="sa" className="inline-block h-3 w-3 rounded-sm border border-green-800 bg-success-soft" />],
        ["Reserved", <span key="sr" className="inline-block h-3 w-3 rounded-sm border border-orange-700 bg-orange-200" />],
        ["Occupied", <span key="so" className="inline-block h-3 w-3 rounded-sm border border-red-700 bg-red-200" />],
        ["Buffer slot (dashed)", <span key="b" className="inline-block h-3 w-3 rounded-sm border border-dashed border-slate-600" />],
      ]
    : [
        ["Slot", <span key="s" className="inline-block h-3 w-3 rounded-sm border border-blue-900 bg-accent-soft" />],
        ["Buffer slot", <span key="b" className="inline-block h-3 w-3 rounded-sm border border-dashed border-amber-700 bg-warning-soft" />],
      ];
  const items: [string, ReactNode][] = [
    ["Entry gate (boom gate)", <span key="e" className="inline-block h-3 w-3 rounded-sm bg-green-600" />],
    ["Exit gate", <span key="x" className="inline-block h-3 w-3 rounded-sm bg-danger" />],
    ["Road", <span key="r" className="inline-block h-3 w-3 rounded-sm bg-slate-600" />],
    ...slotItems,
    ["Unavailable", <span key="u" className="inline-block h-3 w-3 rounded-sm border border-slate-500 bg-slate-300" />],
    ["Obstacle", <span key="o" className="inline-block h-3 w-3 rounded-sm bg-slate-800" />],
    ["Mall entrance", <span key="m" className="inline-block h-3 w-3 rounded bg-violet-600" />],
    ["Lift", <span key="l" className="inline-block h-3 w-3 rounded bg-sky-600" />],
    ["Escalator", <span key="k" className="inline-block h-3 w-3 rounded bg-teal-600" />],
  ];
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {items.map(([label, swatch]) => (
        <li key={label} className="flex items-center gap-1.5">
          {swatch}
          {label}
        </li>
      ))}
      <li className="flex items-center gap-1.5">
        <span className="font-bold text-fg">▶</span> One-way lane
      </li>
      {showRoute ? (
        <li className="flex items-center gap-1.5">
          <span className="inline-block h-1 w-4 rounded-full bg-amber-500" /> Route
        </li>
      ) : null}
      {showWalk ? (
        <li className="flex items-center gap-1.5">
          <span className="inline-block w-4 border-t-2 border-dashed border-violet-600" /> Walk to the nearest entrance
        </li>
      ) : null}
    </ul>
  );
}
