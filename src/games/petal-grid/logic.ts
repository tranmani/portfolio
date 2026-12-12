import type { Rand } from "../core/rng";

/**
 * Petal Grid rules, without drawing. The garden is an 8 by 8 grid of colour
 * indexes (0 is empty). A shape is a list of [col, row] cells from its top left.
 */
export const N = 8;
export type Grid = number[];
export type Cells = [number, number][];

export interface Piece {
  /** Index into SHAPES, kept so a saved tray restores exactly. */
  k: number;
  cells: Cells;
  color: number;
}

const S = (rows: string[]): Cells => {
  const out: Cells = [];
  rows.forEach((r, y) => [...r].forEach((ch, x) => ch === "#" && out.push([x, y])));
  return out;
};

/** Shapes with a weight: small ones are common, awkward big ones are rare. */
export const SHAPES: [Cells, number][] = [
  [S(["#"]), 3],
  [S(["##"]), 6],
  [S(["#", "#"]), 6],
  [S(["###"]), 6],
  [S(["#", "#", "#"]), 6],
  [S(["####"]), 4],
  [S(["#", "#", "#", "#"]), 4],
  [S(["#####"]), 2],
  [S(["#", "#", "#", "#", "#"]), 2],
  [S(["##", "##"]), 7],
  [S(["###", "###", "###"]), 2],
  [S(["##", "#."]), 5],
  [S(["##", ".#"]), 5],
  [S(["#.", "##"]), 5],
  [S([".#", "##"]), 5],
  [S(["###", "#..", "#.."]), 2],
  [S(["###", "..#", "..#"]), 2],
  [S(["#..", "#..", "###"]), 2],
  [S(["..#", "..#", "###"]), 2],
  [S(["###", ".#."]), 4],
  [S([".#.", "###"]), 4],
  [S(["#.", "##", "#."]), 4],
  [S([".#", "##", ".#"]), 4],
  [S(["##.", ".##"]), 3],
  [S([".##", "##."]), 3],
  [S(["#.", "##", ".#"]), 3],
  [S([".#", "##", "#."]), 3],
  [S(["#..", "###"]), 4],
  [S(["..#", "###"]), 4],
  [S(["###", "#.."]), 4],
  [S(["###", "..#"]), 4],
  [S(["##", "##", "##"]), 2],
  [S(["###", "###"]), 2],
];
export const COLORS = 7;

export function emptyGrid(): Grid {
  return new Array(N * N).fill(0);
}

export function size(cells: Cells): [number, number] {
  let w = 0;
  let h = 0;
  for (const [x, y] of cells) {
    w = Math.max(w, x + 1);
    h = Math.max(h, y + 1);
  }
  return [w, h];
}

/** Turns a shape a quarter clockwise and moves it back to the top left. */
export function rotate(cells: Cells): Cells {
  const [, h] = size(cells);
  return cells.map(([x, y]) => [h - 1 - y, x] as [number, number]);
}

export function fits(g: Grid, cells: Cells, cx: number, cy: number): boolean {
  for (const [x, y] of cells) {
    const gx = cx + x;
    const gy = cy + y;
    if (gx < 0 || gy < 0 || gx >= N || gy >= N || g[gy * N + gx]) return false;
  }
  return true;
}

export function fitsAnywhere(g: Grid, cells: Cells): boolean {
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (fits(g, cells, x, y)) return true;
  return false;
}

/** Fits in any of its four turns. */
/** True when the shape fits somewhere after at most `turns` quarter turns. */
export function fitsTurned(g: Grid, cells: Cells, turns = 3): boolean {
  let c = cells;
  for (let i = 0; i <= Math.min(3, turns); i++) {
    if (fitsAnywhere(g, c)) return true;
    c = rotate(c);
  }
  return false;
}

export interface Placed {
  rows: number[];
  cols: number[];
  /** Cells emptied by the clear, with the colour they had, for the animation. */
  cleared: { i: number; color: number }[];
}

export function place(g: Grid, p: Piece, cx: number, cy: number): Placed {
  for (const [x, y] of p.cells) g[(cy + y) * N + cx + x] = p.color;
  const rows: number[] = [];
  const cols: number[] = [];
  for (let i = 0; i < N; i++) {
    let r = true;
    let c = true;
    for (let j = 0; j < N; j++) {
      if (!g[i * N + j]) r = false;
      if (!g[j * N + i]) c = false;
    }
    if (r) rows.push(i);
    if (c) cols.push(i);
  }
  const cleared: Placed["cleared"] = [];
  const hit = new Set<number>();
  for (const r of rows) for (let j = 0; j < N; j++) hit.add(r * N + j);
  for (const c of cols) for (let j = 0; j < N; j++) hit.add(j * N + c);
  for (const i of hit) {
    cleared.push({ i, color: g[i]! });
    g[i] = 0;
  }
  return { rows, cols, cleared };
}

/** Points for one placement: the cells laid, then lines squared times the streak. */
export function gain(cells: number, lines: number, streak: number, emptied: boolean): number {
  return cells + lines * lines * 20 * streak + (emptied ? 300 : 0);
}

export function makePiece(rng: Rand, k?: number): Piece {
  const kk = k ?? rng.weighted(SHAPES.map(([, w], i) => [i, w] as const));
  return { k: kk, cells: SHAPES[kk]![0].map((c) => [...c] as [number, number]), color: 1 + rng.int(0, COLORS - 1) };
}

/**
 * Deals a tray of three. A tray where nothing fits is redealt a few times, so a
 * run ends because of the player's choices, not one cruel deal.
 */
export function deal(rng: Rand, g: Grid): Piece[] {
  let tray: Piece[] = [];
  for (let tries = 0; tries < 6; tries++) {
    tray = [makePiece(rng), makePiece(rng), makePiece(rng)];
    if (tray.some((p) => fitsAnywhere(g, p.cells))) return tray;
  }
  return tray;
}

export function isEmpty(g: Grid): boolean {
  return g.every((v) => !v);
}
