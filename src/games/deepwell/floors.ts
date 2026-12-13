import type { Rand } from "../core/rng";
import { BOSS_BY_ACT, FINAL_FLOOR, MONS, type MonKind, type OmenId } from "./content";
import { FLOOR, FOUNTAIN, GH, GW, SHRINE, SPIKES, STAIRS, WALL, abyssTier, actIndex, bfs, idx, monAt, type Mon, type Pt, type Run } from "./state";

/**
 * Laying out Deepwell's floors: cave floors with walls, spikes, monsters and
 * loot, boss rooms with pillars, and from generation 2 on the extras that make
 * floors differ: omens, fountains, shrines, powder kegs and mimics.
 *
 * Every random draw here comes from the layout generator, which is seeded by
 * the run seed and the floor number. Runs from before generation 2 skip every
 * new draw, so their floors come out exactly as they always did.
 */

export function makeMon(r: Run, kind: MonKind, x: number, y: number, elite = false): Mon {
  const info = MONS[kind];
  let hp: number;
  if (info.prop) hp = 1;
  else if (info.boss) {
    hp = info.hp;
    if (r.pressure >= 5) hp = Math.round(hp * 1.5);
    if (r.depth > FINAL_FLOOR) hp = Math.round(hp * (1 + (r.depth - FINAL_FLOOR) / 20));
  } else {
    hp = info.hp + Math.min(5, actIndex(r.depth)) + abyssTier(r.depth) + (r.pressure >= 1 ? 1 : 0);
    if (kind === "slimelet") hp = 1 + Math.floor(actIndex(r.depth) / 2);
    if (elite) hp = Math.ceil(hp * 1.5) + 1;
  }
  // A sleeping mimic is met when it wakes, not when it is placed: the bestiary must not give it away.
  if (!info.prop && kind !== "mimic" && !r.seen.includes(kind)) r.seen.push(kind);
  return { id: r.nextId++, kind, x, y, hp, max: hp, intent: { t: "idle" }, cd: 0, elite, t: 0, flag: false };
}

export function pickKind(r: Run, rng: Rand): MonKind {
  const act = actIndex(r.depth) + 1;
  const pool = (Object.keys(MONS) as MonKind[]).filter((k) => MONS[k].act > 0 && MONS[k].act <= act);
  // Fresh monsters of the current act turn up more often, so each act feels new.
  return rng.weighted(pool.map((k): [MonKind, number] => [k, MONS[k].weight * (MONS[k].act === Math.min(act, 5) ? 1.6 : 1)]));
}

export function eliteChance(r: Run): number {
  const a = actIndex(r.depth);
  const tier = abyssTier(r.depth);
  if (tier > 0) return Math.min(0.6, 0.3 + 0.04 * tier) * (r.pressure >= 4 ? 1.3 : 1);
  return a === 0 ? 0 : 0.06 * a * (r.pressure >= 4 ? 2 : 1);
}

const PILLARS: Pt[][] = [
  [],
  [
    [1, 2],
    [5, 2],
    [1, 6],
    [5, 6],
  ],
  [
    [2, 3],
    [4, 3],
    [2, 5],
    [4, 5],
  ],
  [
    [0, 4],
    [6, 4],
    [3, 5],
  ],
];

export function buildBossFloor(r: Run, rng: Rand): void {
  const kind = BOSS_BY_ACT[(r.depth / 5 - 1) % 5]!;
  r.tiles = new Array<number>(GW * GH).fill(FLOOR);
  const layout = kind === "heart" ? [] : rng.pick(PILLARS);
  for (const [x, y] of layout) r.tiles[idx(x, y)] = WALL;
  r.p.x = 3;
  r.p.y = GH - 1;
  const at: Pt = kind === "heart" ? [3, 4] : kind === "sporemother" ? [3, 2] : [3, 1];
  r.tiles[idx(at[0], at[1])] = FLOOR;
  r.mons.push(makeMon(r, kind, at[0], at[1]));
  if (kind === "ratking") {
    r.mons.push({ ...makeMon(r, "rat", 1, 1), bare: true }, { ...makeMon(r, "rat", 5, 1), bare: true });
  }
}

const OMEN_IDS: OmenId[] = ["vault", "swarm", "den", "cursed", "powder"];

/** True for runs that build floors with omens, fountains, shrines, kegs and mimics. */
export const freshGen = (r: Run) => (r.gen ?? 1) >= 2;

export function buildCaveFloor(r: Run, rng: Rand): void {
  let tiles: number[] = [];
  let start: Pt = [3, GH - 1];
  let dist: number[] = [];
  for (let tries = 0; tries < 40; tries++) {
    tiles = new Array<number>(GW * GH).fill(FLOOR);
    const density = Math.min(0.26, 0.13 + r.depth * 0.005);
    for (let i = 0; i < tiles.length; i++) if (rng.chance(density)) tiles[i] = WALL;
    start = [rng.int(1, GW - 2), GH - 1];
    tiles[idx(start[0], start[1])] = FLOOR;
    dist = bfs(tiles, start[0], start[1]);
    let reach = 0;
    let far = 0;
    for (let i = 0; i < tiles.length; i++) {
      if (dist[i]! >= 0) reach++;
      far = Math.max(far, dist[i]!);
    }
    if (reach >= GW * GH * 0.62 && far >= 9) break;
  }
  for (let i = 0; i < tiles.length; i++) if (dist[i]! < 0) tiles[i] = WALL;
  let far = 0;
  for (let i = 0; i < tiles.length; i++) if (dist[i]! > dist[far]!) far = i;
  tiles[far] = STAIRS;
  r.tiles = tiles;
  r.p.x = start[0];
  r.p.y = start[1];

  const fresh = freshGen(r);
  const omen: OmenId | null = fresh && r.depth >= 3 && rng.chance(0.3) ? rng.pick(OMEN_IDS) : null;
  r.omen = omen;

  const free = (minDist: number): Pt | null => {
    for (let k = 0; k < 80; k++) {
      const x = rng.int(0, GW - 1);
      const y = rng.int(0, GH - 1);
      const i = idx(x, y);
      if (tiles[i] !== FLOOR || dist[i]! < minDist) continue;
      if (monAt(r, x, y) || r.loot.some((l) => l.x === x && l.y === y)) continue;
      return [x, y];
    }
    return null;
  };

  if (r.depth >= 2) {
    const spikes = rng.int(1, Math.min(5, 1 + Math.floor(r.depth / 3))) + (omen === "cursed" ? 4 : 0);
    for (let i = 0; i < spikes; i++) {
      const pt = free(2);
      if (pt) tiles[idx(pt[0], pt[1])] = SPIKES;
    }
  }
  const count = Math.min(12, 4 + Math.floor(r.depth * 0.3)) + Math.min(4, abyssTier(r.depth)) + (r.pressure >= 3 ? 1 : 0) + (omen === "swarm" ? 3 : 0);
  for (let i = 0; i < count; i++) {
    const pt = free(3);
    if (pt) r.mons.push(makeMon(r, pickKind(r, rng), pt[0], pt[1], rng.chance(eliteChance(r))));
  }
  if (omen === "den")
    for (let i = 0; i < 2; i++) {
      const pt = free(4);
      if (pt) r.mons.push(makeMon(r, pickKind(r, rng), pt[0], pt[1], true));
    }
  const coins = rng.int(1, 3) + (omen === "vault" ? 3 : 0);
  for (let i = 0; i < coins; i++) {
    const pt = free(1);
    if (pt) r.loot.push({ x: pt[0], y: pt[1], kind: "coin", n: rng.int(2, 4 + r.depth) });
  }
  const lucky = rng.chance(0.45) ? 1 : 0;
  const chests = omen === "vault" ? 2 : lucky + (omen === "den" ? 1 : 0);
  for (let i = 0; i < chests; i++) {
    const pt = free(2);
    if (!pt) continue;
    // From the Bone Galleries' end on, some chests bite back.
    if (fresh && r.depth >= 6 && rng.chance(0.2)) r.mons.push(makeMon(r, "mimic", pt[0], pt[1]));
    else r.loot.push({ x: pt[0], y: pt[1], kind: "chest", n: 0 });
  }
  if (!fresh) return;
  if (r.depth >= 2 && rng.chance(0.22)) {
    const pt = free(2);
    if (pt) tiles[idx(pt[0], pt[1])] = FOUNTAIN;
  }
  if (r.depth >= 3 && rng.chance(0.2)) {
    const pt = free(3);
    if (pt) tiles[idx(pt[0], pt[1])] = SHRINE;
  }
  const kegs = omen === "powder" ? 5 : r.depth >= 2 && rng.chance(0.4) ? rng.int(1, 2) : 0;
  for (let i = 0; i < kegs; i++) {
    const pt = free(3);
    if (pt) r.mons.push(makeMon(r, "barrel", pt[0], pt[1]));
  }
}

/** The Dowsing Rod's fountain: drawn from the run's own generator, so the shared layout stays the same for everyone. */
export function addFountain(r: Run, rng: Rand): void {
  if (r.tiles.includes(FOUNTAIN)) return;
  const spots: number[] = [];
  for (let i = 0; i < r.tiles.length; i++) {
    const x = i % GW;
    const y = Math.floor(i / GW);
    if (r.tiles[i] === FLOOR && !monAt(r, x, y) && !r.loot.some((l) => l.x === x && l.y === y) && Math.abs(x - r.p.x) + Math.abs(y - r.p.y) >= 2) spots.push(i);
  }
  if (spots.length) r.tiles[rng.pick(spots)] = FOUNTAIN;
}
