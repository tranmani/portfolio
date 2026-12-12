/**
 * Rollbound's act map: a branching grid of rooms, bottom to top, with the
 * boss at the end. Paths fork and merge like a trail map; the player picks
 * one connected room per floor. Generation only, drawing is in mapdraw.ts.
 */
import type { Rand } from "../core/rng";
import { ROOMS_PER_ACT, type Room } from "./content";

export interface MapNode {
  /** Floor, from 0. The last floor holds only the boss. */
  r: number;
  /** Lane, from 0 to LANES - 1. */
  c: number;
  room: Room;
  /** Node indices on the next floor this room leads to. */
  next: number[];
}

export const LANES = 5;
const PATHS = 4;

/** Floors on this map, boss included. A save from before longer acts keeps its seven. */
export function floorsOf(map: readonly MapNode[]): number {
  const boss = map.find((n) => n.room === "boss");
  return boss ? boss.r + 1 : ROOMS_PER_ACT;
}

/**
 * Enemies get tougher floor by floor within an act, so the extra rooms of a
 * long act pay for the loot they hand out. HP and damage multipliers.
 */
export function floorRamp(floor: number, boss: boolean): { hp: number; hit: number } {
  if (boss) return { hp: 1.25, hit: 1.12 };
  const k = Math.min(Math.max(0, floor), 10);
  return { hp: 1 + 0.05 * k, hit: 1 + 0.025 * k };
}

/**
 * Builds one act's map with `floors` floors, the last being the boss.
 * Paths never cross, so the drawing never shows an X between two edges.
 */
export function makeMap(g: Rand, floors: number, peril: number): MapNode[] {
  const last = floors - 2;
  const edges = new Set<string>();
  const cells = new Set<string>();
  const key = (r: number, c: number) => `${r}:${c}`;
  const starts: number[] = [];
  for (let p = 0; p < PATHS; p++) {
    let c = g.int(0, LANES - 1);
    // The first two paths start apart so floor 1 is a real choice.
    if (p === 1) while (c === starts[0]) c = g.int(0, LANES - 1);
    starts.push(c);
    cells.add(key(0, c));
    for (let r = 0; r < last; r++) {
      const opts = [c - 1, c, c + 1].filter((x) => x >= 0 && x < LANES);
      g.shuffle(opts);
      let nc = c;
      for (const o of opts) {
        // A diagonal is blocked if the opposite diagonal already exists.
        if (o !== c && edges.has(`${r}:${o}>${c}`)) continue;
        nc = o;
        break;
      }
      edges.add(`${r}:${c}>${nc}`);
      c = nc;
      cells.add(key(r + 1, c));
    }
  }
  const nodes: MapNode[] = [];
  const at = new Map<string, number>();
  for (let r = 0; r <= last; r++)
    for (let c = 0; c < LANES; c++)
      if (cells.has(key(r, c))) {
        at.set(key(r, c), nodes.length);
        nodes.push({ r, c, room: "fight", next: [] });
      }
  const boss = nodes.length;
  nodes.push({ r: floors - 1, c: Math.floor(LANES / 2), room: "boss", next: [] });
  for (const e of edges) {
    const [r, rest] = e.split(":") as [string, string];
    const [a, b] = rest.split(">").map(Number) as [number, number];
    const from = at.get(key(+r, a));
    const to = at.get(key(+r + 1, b));
    if (from === undefined || to === undefined) continue;
    const n = nodes[from]!;
    if (!n.next.includes(to)) n.next.push(to);
  }
  for (const n of nodes) {
    if (n.r === last) n.next = [boss];
    n.next.sort((x, y) => nodes[x]!.c - nodes[y]!.c);
  }
  const parents = (i: number) => nodes.filter((n) => n.next.includes(i)).map((n) => n.room);
  nodes.forEach((n, i) => {
    if (n.room === "boss") return;
    if (n.r === 0) n.room = "fight";
    // The floor before the boss is a campfire or, sometimes, a shop.
    else if (n.r === last) n.room = g.chance(0.75) || parents(i).includes("shop") ? "rest" : "shop";
    else {
      const w: [Room, number][] = [
        ["fight", 44],
        ["elite", n.r >= 2 ? (peril >= 5 ? 20 : 13) : 0],
        ["shop", n.r >= 2 ? 12 : 4],
        ["rest", n.r >= 2 && n.r < last - 1 ? 9 : 0],
        ["shrine", 18],
      ];
      const from = parents(i);
      let pick: Room = "fight";
      for (let t = 0; t < 6; t++) {
        pick = g.weighted(w);
        // No two elites, shops or campfires in a row on one path.
        if (pick === "fight" || pick === "shrine" || !from.includes(pick)) break;
        pick = "fight";
      }
      n.room = pick;
    }
  });
  // The boss is always reached through at least one campfire.
  if (!nodes.some((n) => n.r === last && n.room === "rest")) {
    const n = nodes.find((x) => x.r === last && x.room !== "shop") ?? nodes.find((x) => x.r === last);
    if (n) n.room = "rest";
  }
  // Every act offers at least one elite and one shop somewhere on the map, never
  // next to another room of the same kind.
  const clear = (i: number, want: Room) => !parents(i).includes(want) && !nodes[i]!.next.some((k) => nodes[k]!.room === want);
  for (const want of ["elite", "shop"] as Room[]) {
    if (nodes.some((n) => n.room === want)) continue;
    const pool = (lo: number, kinds: Room[]) =>
      nodes.flatMap((n, i) => (n.r >= lo && n.r < last && kinds.includes(n.room) && clear(i, want) ? [i] : []));
    let pick = pool(2, ["fight"]);
    if (!pick.length) pick = pool(1, ["fight", "shrine"]);
    if (!pick.length) pick = pool(1, ["fight", "shrine", "rest"]);
    if (pick.length) nodes[pick[g.int(0, pick.length - 1)]!]!.room = want;
  }
  return nodes;
}
