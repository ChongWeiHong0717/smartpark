// Pure map types shared by the editor (client) and the services (server).

export const DIRS = ["N", "E", "S", "W"] as const;
export type Dir = (typeof DIRS)[number];

export const CELL_KINDS = ["road", "oneway", "obstacle", "entrance", "exit", "mall_entrance", "lift", "escalator"] as const;
export type CellKind = (typeof CELL_KINDS)[number];

/** Walk-in access points for people (mall door, lifts, escalators). Not drivable, so never on a route. */
export const PEDESTRIAN_KINDS = ["mall_entrance", "lift", "escalator"] as const satisfies readonly CellKind[];
export type PedestrianKind = (typeof PEDESTRIAN_KINDS)[number];

export function isPedestrian(kind: CellKind | undefined): kind is PedestrianKind {
  return (PEDESTRIAN_KINDS as readonly string[]).includes(kind ?? "");
}

export type Point = { x: number; y: number };

export type Cell = Point & { kind: CellKind; direction?: Dir | null };

export type SlotDraft = Point & {
  /** Database id for saved slots; absent for slots added in the editor. */
  id?: number;
  /** Stable key used by the editor and to report issues. */
  key: string;
  label: string;
  facing: Dir;
  isBuffer: boolean;
  isUnavailable: boolean;
};

export type Layout = { width: number; height: number; cells: Cell[]; slots: SlotDraft[] };



export const LIMITS = {
  minGrid: 5,
  maxGridWidth: 60,
  maxGridHeight: 40,
  maxLabelLength: 10,
  maxNameLength: 60,
  maxHourlyRateSen: 100_000,
} as const;

export const DELTA: Record<Dir, Point> = {
  N: { x: 0, y: -1 },
  E: { x: 1, y: 0 },
  S: { x: 0, y: 1 },
  W: { x: -1, y: 0 },
};

export function opposite(dir: Dir): Dir {
  return ({ N: "S", E: "W", S: "N", W: "E" } as const)[dir];
}

export function rotateDir(dir: Dir, steps = 1): Dir {
  return DIRS[(DIRS.indexOf(dir) + steps + 4 * 100) % 4]!;
}

export function step(p: Point, dir: Dir): Point {
  return { x: p.x + DELTA[dir].x, y: p.y + DELTA[dir].y };
}

export function pointKey(p: Point): string {
  return `${p.x},${p.y}`;
}

export function isDrivable(kind: CellKind | undefined): boolean {
  return kind === "road" || kind === "oneway" || kind === "entrance" || kind === "exit";
}
