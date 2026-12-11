/**
 * Rune Bastion shared shapes: the types the simulation, the drawing and the
 * panels all use, plus tower stats and road geometry.
 */
import {
  CELL,
  tower,
  type Diff,
  type DmgType,
  type EnemyDef,
  type MapDef,
  type Runes,
  type Target,
  type TowerDef,
  type TowerKind,
} from "./content";

export interface Road {
  pts: number[];
  /** Cumulative length at each corner. */
  acc: number[];
  len: number;
}

export interface Enemy {
  id: number;
  def: EnemyDef;
  hp: number;
  max: number;
  x: number;
  y: number;
  d: number;
  road: number;
  speed: number;
  armor: number;
  mr: number;
  bounty: number;
  hpm: number;
  slowT: number;
  slowK: number;
  freezeT: number;
  stunT: number;
  poisonT: number;
  stacks: number;
  poisonDps: number;
  corrode: boolean;
  plague: boolean;
  burnT: number;
  burnDps: number;
  clock: number;
  faded: boolean;
  ward: boolean;
  abilityT: number;
  dashT: number;
  flash: number;
  face: number;
  alive: boolean;
  /** Tower that last poisoned it, for kill credit. */
  poisoner: Tower | null;
}

export interface Tower {
  id: number;
  def: TowerDef;
  c: number;
  r: number;
  x: number;
  y: number;
  lvl: number;
  branch: 0 | 1 | 2;
  target: Target;
  cd: number;
  spent: number;
  kills: number;
  dmg: number;
  off: number;
  rampId: number;
  rampT: number;
  strikes: number;
  recoil: number;
  aim: number;
  beam: Enemy | null;
}

export type ShotKind = "arrow" | "bolt" | "ball" | "cluster" | "shard" | "orb" | "glob";
export interface Shot {
  kind: ShotKind;
  x: number;
  y: number;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  t: number;
  dur: number;
  target: Enemy | null;
  dmg: number;
  type: DmgType | "true";
  from: Tower;
  splash: number;
  crit: boolean;
  hit: Set<number> | null;
  vx: number;
  vy: number;
}

export interface Zap {
  pts: number[];
  life: number;
  max: number;
  color: string;
  width: number;
}

export interface Fire {
  x: number;
  y: number;
  r: number;
  t: number;
  dps: number;
  from: Tower;
}

export interface Ev {
  k: "kill" | "leak" | "hit" | "boom" | "crit" | "freeze" | "stomp" | "wave" | "banish" | "heal" | "meteor" | "boss" | "interest" | "summon";
  x: number;
  y: number;
  n?: number;
  kind?: string;
  r?: number;
}

export interface Config {
  map: MapDef;
  mapIdx: number;
  tier: number;
  pool: number;
  diff: Diff;
  mods: readonly string[];
  runes: Runes;
  endless: boolean;
  /** Waves in this run (Infinity in Endless). */
  waves: number;
  seed: number;
  /** Towers that may be built; all when empty. */
  allowed: readonly TowerKind[];
}

export interface TowerSave {
  c: number;
  r: number;
  kind: TowerKind;
  lvl: number;
  branch: 0 | 1 | 2;
  target: Target;
  spent: number;
  kills: number;
  dmg: number;
  /** Combat timers, so a resumed tower fires on the same tick as before. Missing in older saves. */
  cd?: number;
  off?: number;
  strikes?: number;
}

export interface Snapshot {
  wave: number;
  gold: number;
  lives: number;
  score: number;
  towers: TowerSave[];
  cds: number[];
  kills: number;
  leaks: number;
  interest: number;
  early: number;
  built: string[];
  bossKills: number;
  time: number;
  /** Seconds left before the next wave calls itself. */
  countdown?: number;
  /** Seconds the field has been clear; the next wave starts after one. */
  settle?: number;
  /** Early-call bonus promised to a queued Next Wave press. */
  quote?: number;
  /** Combat RNG state, so crits and procs replay the same after a resume. */
  rng?: number;
}

export interface Stats {
  dmg: number;
  rate: number;
  range: number;
  splash: number;
  slow: number;
  slowT: number;
  freeze: number;
  chains: number;
  arrows: number;
  crit: number;
  pierce: boolean;
  pen: number;
  stun: number;
  banish: number;
  fire: number;
  beam: boolean;
  pulse: boolean;
}

export const rank = (r: Runes, id: string) => Math.max(0, r[id] ?? 0);

/** A tower's numbers at its level and branch, with runes applied. */
export function towerStats(kind: TowerKind, lvl: number, branch: 0 | 1 | 2, runes: Runes): Stats {
  const d = tower(kind);
  const s: Stats = { dmg: d.dmg, rate: d.rate, range: d.range, splash: 0, slow: 0, slowT: 0, freeze: 0, chains: 0, arrows: 1, crit: 0, pierce: false, pen: 0, stun: 0, banish: 0, fire: 0, beam: false, pulse: false };
  const base = [1, 1.5, 2.2][Math.min(lvl, 3) - 1]!;
  s.dmg = d.dmg * base;
  s.range = d.range + (Math.min(lvl, 3) - 1) * 0.15;
  if (lvl >= 3) s.rate *= 1.1;
  const top = lvl >= 5;
  if (kind === "archer") {
    if (branch === 1) Object.assign(s, { dmg: top ? 18 : 15, rate: top ? 2.5 : 2.2, arrows: top ? 3 : 2, crit: top ? 0.3 : 0.2 });
    if (branch === 2) Object.assign(s, { dmg: top ? 140 : 75, rate: top ? 0.8 : 0.75, range: top ? 4.3 : 3.8, pierce: true, pen: 0.5 });
  } else if (kind === "cannon") {
    s.splash = lvl >= 3 ? 1.0 : 0.9;
    if (branch === 1) Object.assign(s, { dmg: top ? 130 : 75, rate: 0.5, range: 4.5, splash: 1.4, stun: top ? 0.4 : 0 });
    if (branch === 2) Object.assign(s, { dmg: top ? 85 : 55, rate: 0.75, range: 2.6, splash: 1.0, fire: top ? 22 : 12 });
  } else if (kind === "frost") {
    s.slow = [0.35, 0.38, 0.42][Math.min(lvl, 3) - 1]!;
    s.slowT = 1.5;
    if (branch === 1) Object.assign(s, { dmg: top ? 36 : 22, rate: 1.3, slow: 0.45, freeze: top ? 0.25 : 0.15 });
    if (branch === 2) Object.assign(s, { dmg: top ? 24 : 14, rate: 1.1, slow: 0.5, pulse: true, range: top ? s.range + 0.4 : s.range });
    s.slow = Math.min(0.75, s.slow + 0.03 * rank(runes, "frost"));
  } else if (kind === "arcane") {
    if (branch === 1) Object.assign(s, { dmg: top ? 100 : 60, beam: true, rate: 10 });
    if (branch === 2) Object.assign(s, { dmg: top ? 200 : 120, rate: 0.8, banish: top ? 0.3 : 0.25 });
  } else if (kind === "storm") {
    s.chains = 3;
    if (branch === 1) Object.assign(s, { dmg: top ? 80 : 55, chains: top ? 8 : 6, rate: top ? 1.35 : 1.2 });
    if (branch === 2) Object.assign(s, { dmg: top ? 110 : 70, stun: 0.8 });
  } else if (kind === "venom") {
    if (branch === 1) s.dmg = top ? 34 : 22;
    if (branch === 2) s.dmg = top ? 30 : 20;
  }
  s.dmg *= 1 + 0.1 * rank(runes, kind);
  s.range *= 1 + 0.05 * rank(runes, "sight");
  return s;
}

export function makeRoad(path: [number, number][]): Road {
  const pts: number[] = [];
  for (const [c, r] of path) pts.push((c + 0.5) * CELL, (r + 0.5) * CELL);
  const acc = [0];
  for (let i = 2; i < pts.length; i += 2) acc.push(acc[acc.length - 1]! + Math.hypot(pts[i]! - pts[i - 2]!, pts[i + 1]! - pts[i - 1]!));
  return { pts, acc, len: acc[acc.length - 1]! };
}

/** Point at distance d along a road. Flyers follow the road too, floating above it. */
export function roadAt(rd: Road, d: number, out: { x: number; y: number }): void {
  let i = 1;
  while (i < rd.acc.length - 1 && rd.acc[i]! < d) i++;
  const a = rd.acc[i - 1]!;
  const seg = rd.acc[i]! - a || 1;
  const k = Math.max(0, Math.min(1, (d - a) / seg));
  out.x = rd.pts[(i - 1) * 2]! + (rd.pts[i * 2]! - rd.pts[(i - 1) * 2]!) * k;
  out.y = rd.pts[(i - 1) * 2 + 1]! + (rd.pts[i * 2 + 1]! - rd.pts[(i - 1) * 2 + 1]!) * k;
}
