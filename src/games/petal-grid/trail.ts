import { Rand, hashString } from "../core/rng";
import { load } from "../core/store";
import type { Feat, Rec } from "../core/journal";
import { N, COLORS, emptyGrid, type Grid } from "./logic";

/**
 * Garden trail: sixty puzzle gardens. Each starts half grown, with golden
 * petals hidden in the growth. Clear every golden petal with line clears to
 * finish the garden; fewer shapes earn more stars. Layouts come from the
 * garden number, so garden 12 is the same for everyone.
 */
export const GARDENS = 60;
/** Stars per trail garden, kept apart from the score tables. */
export const TRAIL_KEY = "petal-grid:trail";

export function trailStars(): number[] {
  const raw = load<unknown>(TRAIL_KEY, []);
  return Array.from({ length: GARDENS }, (_, i) => {
    const v = Array.isArray(raw) ? raw[i] : 0;
    return typeof v === "number" && v >= 0 && v <= 3 ? v : 0;
  });
}

export const gardenOpen = (n: number, st: number[]) => n === 1 || (st[n - 2] ?? 0) > 0;
/** The colour index of a golden petal. Shapes never use it. */
export const GOLD = COLORS + 1;

export interface Garden {
  grid: Grid;
  gold: number;
  /** Shapes for three stars. */
  par: number;
}

export function garden(n: number): Garden {
  const rng = new Rand(hashString(`petal-grid:trail:${n}`));
  const g = emptyGrid();
  const fill = Math.min(0.46, 0.16 + n * 0.005);
  const gold = Math.min(10, 2 + Math.floor(n / 6));
  // Growth comes in clumps, which reads as a garden and leaves real gaps to fill.
  const want = Math.round(N * N * fill);
  let tries = 0;
  let filled = 0;
  while (filled < want && tries++ < 400) {
    const x = rng.int(0, N - 1);
    const y = rng.int(0, N - 1);
    const w = rng.int(1, 3);
    const h = rng.int(1, 2);
    const color = 1 + rng.int(0, COLORS - 1);
    for (let dy = 0; dy < h; dy++)
      for (let dx = 0; dx < w; dx++) {
        const i = (y + dy) * N + x + dx;
        if (x + dx >= N || y + dy >= N || g[i] || filled >= want) continue;
        g[i] = color;
        if (fullLine(g, x + dx, y + dy)) g[i] = 0;
        else filled++;
      }
  }
  // Golden petals replace growth cells, spread across rows so one clear never takes them all.
  const cells = g.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
  rng.shuffle(cells);
  const rowsUsed = new Map<number, number>();
  let placed = 0;
  for (const i of cells) {
    if (placed >= gold) break;
    const r = Math.floor(i / N);
    if ((rowsUsed.get(r) ?? 0) >= 2) continue;
    rowsUsed.set(r, (rowsUsed.get(r) ?? 0) + 1);
    g[i] = GOLD;
    placed++;
  }
  return { grid: g, gold: placed, par: 4 + placed * 2 + Math.floor(n / 10) };
}

function fullLine(g: Grid, x: number, y: number): boolean {
  let r = true;
  let c = true;
  for (let j = 0; j < N; j++) {
    if (!g[y * N + j]) r = false;
    if (!g[j * N + x]) c = false;
  }
  return r || c;
}

export function goldLeft(g: Grid): number {
  let n = 0;
  for (const v of g) if (v === GOLD) n++;
  return n;
}

export function starsFor(shapes: number, par: number): number {
  return shapes <= par ? 3 : shapes <= Math.ceil(par * 1.5) ? 2 : 1;
}

export interface Ctx {
  mode: string;
  /** Lines cleared by the last placement. */
  burst: number;
  lines: number;
  streak: number;
  cleans: number;
  score: number;
  trailDone: number;
  stars: number;
  threes: number;
}

export const FEATS: readonly Feat<Ctx>[] = [
  { id: "double", name: "Double bloom", text: "Clear two lines with one shape.", test: (c) => c.burst >= 2 },
  { id: "quad", name: "Full bouquet", text: "Clear four lines with one shape.", test: (c) => c.burst >= 4 },
  { id: "streak8", name: "In the flow", text: "Reach a x8 combo streak.", test: (c) => c.streak >= 8 },
  { id: "streak15", name: "Endless spring", text: "Reach a x15 combo streak.", test: (c) => c.streak >= 15 },
  { id: "clean3", name: "Tidy gardener", text: "Get three board clears in one game.", test: (c) => c.cleans >= 3 },
  { id: "lines150", name: "Long border", text: "Clear 150 lines in one game.", test: (c) => c.lines >= 150 },
  { id: "score25k", name: "Prize garden", text: "Score 25,000 in Classic.", test: (c) => c.mode === "classic" && c.score >= 25000 },
  { id: "daily5k", name: "Daily bloom", text: "Score 5,000 in a Daily.", test: (c) => c.mode === "daily" && c.score >= 5000 },
  { id: "trail10", name: "First steps", text: "Beat level 10.", test: (c) => c.trailDone >= 10 },
  { id: "trail30", name: "Halfway", text: "Beat level 30.", test: (c) => c.trailDone >= 30 },
  { id: "trail60", name: "Trail's end", text: "Beat all 60 levels.", test: (c) => c.trailDone >= GARDENS },
  { id: "stars", name: "Golden trail", text: "Get three stars on every level.", test: (c) => c.threes >= GARDENS },
];

export const RECORDS: readonly Rec[] = [
  { key: "streak", label: "Best combo streak" },
  { key: "burst", label: "Most lines at once" },
  { key: "lines", label: "Lines cleared" },
  { key: "stars", label: "Level stars", show: (n) => `${n} of ${GARDENS * 3}` },
  { key: "games", label: "Games played" },
];
