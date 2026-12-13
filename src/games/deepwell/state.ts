import type { HeroId, ItemId, MonKind, OmenId } from "./content";
import { FINAL_FLOOR, FLOORS_PER_ACT, MONS } from "./content";

/**
 * Deepwell's run state and the small helpers every rules module shares. A run
 * is plain JSON: it is saved after every step and a reload carries on exactly
 * where it stopped, generator state included.
 */
export const GW = 7;
export const GH = 9;

export const FLOOR = 0;
export const WALL = 1;
export const STAIRS = 2;
export const SPIKES = 3;
/** Heals once when stepped on, then dries up into plain floor. */
export const FOUNTAIN = 4;
/** Offers a bargain when stepped on; used up once a bargain is struck. */
export const SHRINE = 5;

export type Pt = [number, number];

export type Intent =
  | { t: "idle" }
  | { t: "rest" }
  | { t: "move"; x: number; y: number }
  | { t: "hit"; tiles: Pt[]; dmg: number }
  | { t: "charge"; tiles: Pt[]; dmg: number }
  | { t: "fuse"; n: number; dmg: number }
  | { t: "blink"; x: number; y: number }
  | { t: "summon"; tiles: Pt[]; kind: MonKind };

export interface Mon {
  id: number;
  kind: MonKind;
  x: number;
  y: number;
  hp: number;
  max: number;
  intent: Intent;
  /** Turns until a slow or casting monster may act again. */
  cd: number;
  elite: boolean;
  /** Turns this monster has planned; bosses use it to cycle their patterns. */
  t: number;
  /** Bosses: set once a half-health trick has been used. Skeletons: set once risen. */
  flag: boolean;
  /** Summoned, split or late arrivals: no coins and no points, so waiting around never pays. */
  bare?: boolean;
}

export interface Loot {
  x: number;
  y: number;
  kind: "coin" | "chest";
  n: number;
}

export interface Bones {
  x: number;
  y: number;
  t: number;
}

export interface Player {
  x: number;
  y: number;
  hp: number;
  max: number;
  atk: number;
  coins: number;
  items: ItemId[];
  slots: number;
  ward: number;
  /** Turns until the hero's ability is ready again. */
  cd: number;
  guard: boolean;
  perks: Record<string, number>;
}

export interface Ware {
  id: string;
  name: string;
  text: string;
  cost: number;
  sold: boolean;
}

export type Phase = "play" | "perk" | "relic" | "shop" | "shrine" | "won" | "dead";

export interface Run {
  v: 1;
  hero: HeroId;
  pressure: number;
  depth: number;
  abyss: boolean;
  tiles: number[];
  mons: Mon[];
  loot: Loot[];
  bones: Bones[];
  p: Player;
  relics: string[];
  rng: number;
  /** The run seed. Floors are laid out from it and the floor number, so a daily dungeon is the same for every player whatever they did on earlier floors. */
  seed?: number;
  score: number;
  kills: number;
  turns: number;
  floorTurns: number;
  /** Hits taken on this floor, for the "Untouched" feat. */
  floorHits: number;
  frozen: number;
  nextId: number;
  phase: Phase;
  /** Perk or relic ids on offer while phase is "perk" or "relic". */
  offers: string[];
  shop: Ware[];
  phoenixUsed: boolean;
  /** Every monster kind met in this run, for the bestiary. */
  seen: MonKind[];
  /** How many of each lasting upgrade the shops have sold this run. */
  bought?: Record<string, number>;
  bossesBeaten: number;
  /**
   * Floor generation version. Runs started before omens, shrines, fountains,
   * kegs and mimics existed keep building floors the old way, so a daily
   * dungeon stays the same for everyone who began it on the old rules.
   */
  gen?: number;
  /** This floor's omen, if it has one. */
  omen?: OmenId | null;
  /** Shrine bargains struck this run, for the Pilgrim feat. */
  shrines?: number;
  /** The bargains this floor's shrine first offered, kept so leaving and returning cannot reroll them. */
  shrineDeal?: string[] | null;
}

export type Ev =
  | { t: "dmg"; x: number; y: number; n: number; who: "p" | "m" }
  | { t: "block"; x: number; y: number }
  | { t: "die"; x: number; y: number; kind: MonKind; elite: boolean; keg?: boolean }
  | { t: "boom"; x: number; y: number; keg?: boolean }
  | { t: "zap"; x: number; y: number }
  | { t: "coin"; x: number; y: number; n: number }
  | { t: "item"; item: ItemId }
  | { t: "relic"; id: string }
  | { t: "heal"; n: number }
  | { t: "spawn"; x: number; y: number }
  | { t: "rise"; x: number; y: number }
  | { t: "stairs"; x: number; y: number }
  | { t: "phoenix" }
  | { t: "crack"; x: number; y: number }
  | { t: "bump" }
  | { t: "lit"; x: number; y: number }
  | { t: "whirl" }
  | { t: "wake"; x: number; y: number }
  | { t: "spring"; x: number; y: number }
  /** A monster swings at, shoots or charges along these tiles; only the look depends on it. */
  | { t: "atk"; id: number; x: number; y: number; kind: MonKind; tiles: Pt[]; charge?: boolean }
  /** A wraith left (x, y) for its new tile. */
  | { t: "warp"; id: number; x: number; y: number }
  | { t: "use"; item: ItemId }
  | { t: "skill" };

export const DIRS: Pt[] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];
export const DIRS8: Pt[] = [...DIRS, [1, -1], [1, 1], [-1, 1], [-1, -1]];

export const idx = (x: number, y: number) => y * GW + x;
export const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < GW && y < GH;
export const perk = (r: Run, id: string) => r.p.perks[id] ?? 0;
export const relic = (r: Run, id: string) => r.relics.includes(id);
export const isBossFloor = (depth: number) => depth % FLOORS_PER_ACT === 0;
/** Act index 0 to 4 for the main dive, 5 for the Abyss. */
export const actIndex = (depth: number) => (depth > FINAL_FLOOR ? 5 : Math.ceil(depth / FLOORS_PER_ACT) - 1);

export function tileAt(r: Run, x: number, y: number): number {
  return inside(x, y) ? r.tiles[idx(x, y)]! : WALL;
}

export function monAt(r: Run, x: number, y: number): Mon | null {
  for (const m of r.mons) if (m.hp > 0 && m.x === x && m.y === y) return m;
  return null;
}

/** A mimic that has not woken yet: drawn and treated as a chest. */
export const hidden = (m: Mon) => m.kind === "mimic" && !m.flag;

/** Walking distance from (sx,sy) to every tile; -1 where unreachable. Ghosts ignore walls. */
export function bfs(tiles: number[], sx: number, sy: number, ghost = false): number[] {
  const d = new Array<number>(GW * GH).fill(-1);
  d[idx(sx, sy)] = 0;
  const q: Pt[] = [[sx, sy]];
  for (let i = 0; i < q.length; i++) {
    const [x, y] = q[i]!;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (!inside(nx, ny) || d[idx(nx, ny)]! >= 0) continue;
      if (!ghost && tiles[idx(nx, ny)] === WALL) continue;
      d[idx(nx, ny)] = d[idx(x, y)]! + 1;
      q.push([nx, ny]);
    }
  }
  return d;
}

/** Tiles in a straight line from (x,y) going (dx,dy), stopping before walls, up to n tiles. */
export function line(r: Run, x: number, y: number, dx: number, dy: number, n = 99): Pt[] {
  const out: Pt[] = [];
  for (let i = 1; i <= n; i++) {
    const nx = x + dx * i;
    const ny = y + dy * i;
    if (!inside(nx, ny) || r.tiles[idx(nx, ny)] === WALL) break;
    out.push([nx, ny]);
  }
  return out;
}

/** Open tiles (not walls) among the given points, deduplicated. */
export function open(r: Run, pts: Pt[]): Pt[] {
  const seen = new Set<number>();
  const out: Pt[] = [];
  for (const [x, y] of pts) {
    if (!inside(x, y) || r.tiles[idx(x, y)] === WALL) continue;
    const k = idx(x, y);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push([x, y]);
  }
  return out;
}

/** Tiles at exactly Chebyshev distance d from (cx,cy). */
export function ring(cx: number, cy: number, d: number): Pt[] {
  const out: Pt[] = [];
  for (let y = cy - d; y <= cy + d; y++)
    for (let x = cx - d; x <= cx + d; x++) if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) === d) out.push([x, y]);
  return out;
}

/** How deep into the endless Abyss the run is: 0 before it, then one more every three floors. */
export function abyssTier(depth: number): number {
  return depth > 25 ? Math.floor((depth - 26) / 3) + 1 : 0;
}

export function monDmg(r: Run, m: Mon): number {
  let d = MONS[m.kind].dmg + Math.floor((r.depth - 1) / 6);
  if (m.elite) d++;
  if (r.pressure >= 9) d++;
  return d;
}
