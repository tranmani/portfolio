import type { Rand } from "../core/rng";

/**
 * Bloom Drop rules, without any drawing, so they can be tested.
 *
 * The board is five columns, each a stack of tiles from the bottom up, so
 * gravity is just the array: take a tile out and everything above it falls.
 * A tile holds an exponent: e = 1 is a 2, e = 4 is a 16.
 */
export const COLS = 5;
export const ROWS = 7;

/** A weed: never merges, and crumbles when a merge happens next to it. Only Wild garden grows them. */
export const WEED = 0;

export interface Tile {
  id: number;
  e: number;
}

export type Board = Tile[][];

export interface Merge {
  /** The tile that grew. */
  into: Tile;
  /** Tiles it swallowed, with where they were, for the slide animation. */
  eaten: { tile: Tile; c: number; r: number }[];
  /** Points for this merge, multiplier included. */
  gain: number;
  chain: number;
  /** Weeds that crumbled next to this merge. */
  weeds: { tile: Tile; c: number; r: number }[];
}

let nextId = 1;
export function makeTile(e: number): Tile {
  return { id: nextId++, e };
}

export function emptyBoard(): Board {
  return Array.from({ length: COLS }, () => []);
}

export function valueOf(e: number): number {
  return 2 ** e;
}

export function label(e: number): string {
  const v = valueOf(e);
  if (v < 10000) return String(v);
  if (v < 1e6) return `${Math.round(v / 1024)}k`;
  return `${Math.round(v / 1048576)}M`;
}

export function find(b: Board, t: Tile): [number, number] | null {
  for (let c = 0; c < COLS; c++) {
    const r = b[c]!.indexOf(t);
    if (r >= 0) return [c, r];
  }
  return null;
}

export function at(b: Board, c: number, r: number): Tile | undefined {
  return c >= 0 && c < COLS ? b[c]![r] : undefined;
}

/** A tile fits a column with room, or a full column whose top tile matches it. */
export function canDrop(b: Board, c: number, e: number): boolean {
  const col = b[c];
  if (!col) return false;
  if (col.length < ROWS) return true;
  return col[ROWS - 1]!.e === e;
}

export function stuck(b: Board, e: number): boolean {
  for (let c = 0; c < COLS; c++) if (canDrop(b, c, e)) return false;
  return true;
}

/**
 * Drops a tile into a column. Returns the tile that is now live: the new one,
 * or the top tile it merged into when the column was full.
 */
export function drop(b: Board, c: number, t: Tile): { live: Tile; topMerge: boolean; weeds: Merge["weeds"] } {
  const col = b[c]!;
  if (col.length < ROWS) {
    col.push(t);
    return { live: t, topMerge: false, weeds: [] };
  }
  const top = col[ROWS - 1]!;
  top.e += 1;
  // A merge into the top tile clears weeds beside it, like any other merge.
  const weeds = weedsNear(b, [[c, ROWS - 1]]);
  pull(b, weeds);
  return { live: top, topMerge: true, weeds };
}

/** Weeds touching any of the given cells, each listed once. */
function weedsNear(b: Board, cells: [number, number][]): Merge["weeds"] {
  const out: Merge["weeds"] = [];
  for (const [pc, pr] of cells)
    for (const [nc, nr] of [[pc, pr - 1], [pc - 1, pr], [pc + 1, pr], [pc, pr + 1]] as [number, number][]) {
      const n = at(b, nc, nr);
      if (n && n.e === WEED && !out.some((w) => w.tile === n)) out.push({ tile: n, c: nc, r: nr });
    }
  return out;
}

/** Removes tiles from the top down so the indexes of the rest stay valid. */
function pull(b: Board, list: { tile: Tile; c: number; r: number }[]): void {
  for (const x of [...list].sort((a, z) => z.r - a.r)) b[x.c]!.splice(b[x.c]!.indexOf(x.tile), 1);
}

/**
 * One round of merging. Each live tile, in order, swallows every touching tile
 * with the same value and grows once per tile swallowed. Tiles that grew, and
 * tiles that fell because something under them was swallowed, are live in the
 * next round. Returns null when nothing merged, which ends the chain.
 */
export function step(b: Board, live: Tile[], chain: number): { merges: Merge[]; next: Tile[] } | null {
  const before = new Map<Tile, [number, number]>();
  for (let c = 0; c < COLS; c++) b[c]!.forEach((t, r) => before.set(t, [c, r]));

  const merges: Merge[] = [];
  for (const t of live) {
    if (t.e === WEED) continue;
    const p = find(b, t);
    if (!p) continue;
    const [c, r] = p;
    const around: [number, number][] = [
      [c, r - 1],
      [c - 1, r],
      [c + 1, r],
      [c, r + 1],
    ];
    const eaten: Merge["eaten"] = [];
    for (const [nc, nr] of around) {
      const n = at(b, nc, nr);
      if (n && n.e === t.e) eaten.push({ tile: n, c: nc, r: nr });
    }
    if (!eaten.length) continue;
    const weeds = weedsNear(b, [[c, r], ...eaten.map((x): [number, number] => [x.c, x.r])]);
    pull(b, [...eaten, ...weeds]);
    t.e += eaten.length;
    merges.push({ into: t, eaten, weeds, gain: valueOf(t.e) * chain + weeds.length * 25 * chain, chain });
  }
  if (!merges.length) return null;

  const next = new Set<Tile>(merges.map((m) => m.into));
  for (let c = 0; c < COLS; c++)
    b[c]!.forEach((t, r) => {
      const was = before.get(t);
      if (was && (was[0] !== c || was[1] !== r)) next.add(t);
    });
  return { merges, next: [...next] };
}

/**
 * Pushes a weed in under the shortest bed. Returns the bed, or -1 when every
 * bed is full. Shortest first keeps a weed from ending a game that had room.
 */
export function sprout(b: Board, rng: Rand): number {
  let low = ROWS;
  for (const col of b) low = Math.min(low, col.length);
  if (low >= ROWS) return -1;
  const open: number[] = [];
  for (let c = 0; c < COLS; c++) if (b[c]!.length === low) open.push(c);
  const c = open[rng.int(0, open.length - 1)]!;
  b[c]!.unshift(makeTile(WEED));
  return c;
}

/** Weeds come faster as the game goes on. */
export function weedEvery(drops: number): number {
  return Math.max(5, 9 - Math.floor(drops / 120));
}

export function weeds(b: Board): number {
  let n = 0;
  for (const col of b) for (const t of col) if (t.e === WEED) n++;
  return n;
}

export function maxE(b: Board): number {
  let m = 0;
  for (const col of b) for (const t of col) m = Math.max(m, t.e);
  return m;
}

/**
 * Which seeds can come next. The range climbs with the biggest tile ever made,
 * so the board stays busy, and the smallest seeds retire late in a long game.
 */
export function spawnRange(best: number): [number, number] {
  const hi = Math.max(3, Math.min(8, best - 3));
  const lo = Math.max(1, best - 10);
  return [Math.min(lo, hi), hi];
}

export function roll(rng: Rand, best: number): number {
  const [lo, hi] = spawnRange(best);
  const items: [number, number][] = [];
  for (let e = lo; e <= hi; e++) items.push([e, hi - e + 2]);
  return rng.weighted(items);
}

export function serialize(b: Board): number[][] {
  return b.map((col) => col.map((t) => t.e));
}

export function deserialize(raw: unknown): Board {
  const b = emptyBoard();
  if (!Array.isArray(raw)) return b;
  raw.slice(0, COLS).forEach((col, c) => {
    if (Array.isArray(col))
      for (const e of col.slice(0, ROWS)) if (Number.isInteger(e) && e >= 0 && e < 40) b[c]!.push(makeTile(e));
  });
  return b;
}
