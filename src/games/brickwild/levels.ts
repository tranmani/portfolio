import type { Rand } from "../core/rng";

/**
 * Brickwild's rules that need no screen: stage layouts, brick kinds and the
 * upgrade pool. All of it is seeded, so the daily run gives every player the
 * same walls and the same upgrade offers.
 */
export const W = 360;
export const H = 600;
export const TOP = 64;

/**
 * The brick grid grows with the stage: two more columns every three stages, up
 * to 24, so later walls hold many more, smaller bricks in the same space.
 */
export interface Grid {
  cols: number;
  /** Brick width and height in field units. */
  bw: number;
  bh: number;
}

export function gridFor(stage: number): Grid {
  const cols = Math.min(24, 12 + 2 * Math.floor((Math.max(1, stage) - 1) / 3));
  const bw = W / cols;
  return { cols, bw, bh: Math.max(8, bw / 2) };
}

/** The grid of the stage being played. The game sets it when a wall is built; the art reads it. */
export const grid: Grid = gridFor(1);

export function setGrid(stage: number): Grid {
  return Object.assign(grid, gridFor(stage));
}

/** How many bricks a stage aims for before its pattern cuts holes: 60 at stage 1, up to 560. */
export function brickTarget(stage: number): number {
  return Math.min(560, 60 + (Math.max(1, stage) - 1) * 16);
}

export type Kind = "plain" | "steel" | "bomb" | "gold";

export interface Brick {
  c: number;
  r: number;
  kind: Kind;
  hp: number;
  max: number;
  /** Seconds of white flash after a hit. */
  flash: number;
}

export function isBoss(stage: number): boolean {
  return stage % 5 === 0;
}

type Pattern = (c: number, r: number, cols: number, rows: number, rng: Rand) => boolean;

// Each pattern sees the whole grid size, so it keeps its shape on a 12 or a 24 column wall.
const PATTERNS: Pattern[] = [
  () => true,
  (c, r) => (c + r) % 2 === 0 || r % 3 === 0,
  (c, r, cols, rows) => Math.abs(c - (cols - 1) / 2) / ((cols - 1) / 2) < (rows - r) / rows + 0.15,
  (c, r) => r % 2 === 0 || c % 3 === 1,
  (c, r, cols, rows) => Math.abs(c - (cols - 1) / 2) / ((cols - 1) / 2) > r / rows - 0.1 || r === rows - 1,
  (c, _r, cols) => c !== Math.round(cols * 0.17),
  (c, r, cols) => !(Math.abs(c - (cols - 1) / 2) < 1 && r > 1),
  (c, r, cols, rows) => Math.hypot((c - (cols - 1) / 2) / (cols / 2), (r - (rows - 1) / 2) / (rows / 2)) < 1.02,
  (_c, r, _cols, rows, rng) => rng.chance(0.75) || r === 0 || r === rows - 1,
  (c, r) => (Math.floor(c / 2) + Math.floor(r / 2)) % 2 === 0,
  (c, r, cols, rows) => Math.floor(Math.hypot(c - (cols - 1) / 2, (r - (rows - 1) / 2) * 1.6) / 2) % 2 === 0,
  (c, r) => (r + Math.abs((c % 8) - 4)) % 4 < 2,
];

/** Builds the wall for a stage. Layouts are mirrored left to right so they read as designed. */
export function makeStage(rng: Rand, stage: number): Brick[] {
  const boss = isBoss(stage);
  const g = gridFor(stage);
  const cols = g.cols;
  const maxRows = Math.floor(250 / g.bh);
  const rows = boss ? Math.ceil(45 / g.bh) : Math.max(5, Math.min(maxRows, Math.ceil(brickTarget(stage) / cols)));
  const pat = PATTERNS[boss || stage === 1 ? 0 : rng.int(1, PATTERNS.length - 1)]!;
  const tough = Math.min(4, 1 + Math.floor(stage / 4));
  const steelP = boss ? 0.25 : Math.min(0.22, 0.02 + stage * 0.012);
  // Bigger walls carry a few more bombs, so a lucky hit still opens a real hole.
  const bombP = 0.05 + (cols - 12) * 0.002;
  const goldP = 0.03;
  const out: Brick[] = [];
  // A boss wall starts below the boss, about 90 units down whatever the brick height.
  const top = boss ? Math.ceil(90 / g.bh) : 0;
  for (let r = 0; r < rows; r++) {
    const kinds: (Kind | null)[] = [];
    const hps: number[] = [];
    for (let c = 0; c < cols / 2; c++) {
      if (!pat(c, r, cols, rows, rng)) {
        kinds.push(null);
        hps.push(0);
        continue;
      }
      const roll = rng.next();
      const kind: Kind = roll < steelP ? "steel" : roll < steelP + bombP ? "bomb" : roll < steelP + bombP + goldP ? "gold" : "plain";
      kinds.push(kind);
      hps.push(kind === "steel" ? 3 + Math.floor(stage / 6) : kind === "plain" ? 1 + Math.min(tough - 1, Math.floor(((rows - r) / rows) * tough)) : 1);
    }
    for (let c = 0; c < cols; c++) {
      const m = c < cols / 2 ? c : cols - 1 - c;
      const kind = kinds[m];
      if (!kind) continue;
      out.push({ c, r: r + top, kind, hp: hps[m]!, max: hps[m]!, flash: 0 });
    }
  }
  if (!out.length) out.push({ c: Math.floor(cols / 2), r: 0, kind: "plain", hp: 1, max: 1, flash: 0 });
  return out;
}

export function bossHp(stage: number): number {
  return 40 + stage * 10;
}

export interface Upgrade {
  id: string;
  name: string;
  text: string;
  max: number;
}

export const UPGRADES: Upgrade[] = [
  { id: "wide", name: "Wide paddle", text: "+15% Paddle size.", max: 4 },
  { id: "twin", name: "Twin serve", text: "+1 Ball per launch.", max: 2 },
  { id: "power", name: "Heavy ball", text: "+1 Ball DMG.", max: 3 },
  { id: "laser", name: "Paddle lasers", text: "Auto-fire lasers. Higher rank, faster fire rate.", max: 3 },
  { id: "magnet", name: "Magnet", text: "Ball sticks to the paddle. Tap to aim and launch.", max: 1 },
  { id: "blast", name: "Volatile", text: "12% chance: broken bricks explode (AoE).", max: 3 },
  { id: "lucky", name: "Lucky", text: "+Power-up drop rate.", max: 3 },
  { id: "net", name: "Shield", text: "Saves one falling ball each stage.", max: 2 },
  { id: "split", name: "Splitter", text: "6% chance on hit: split the ball.", max: 3 },
  { id: "pierce", name: "Drill", text: "15% Pierce chance through broken bricks.", max: 3 },
  { id: "calm", name: "Calm", text: "-8% Ball speed.", max: 2 },
  { id: "heart", name: "Extra Life", text: "+1 life, right now.", max: 9 },
];

export type Levels = Record<string, number>;

export function lvl(l: Levels, id: string): number {
  return l[id] ?? 0;
}

/** Three different upgrades the player does not have at max yet. A heart is rarer. */
export function offers(rng: Rand, l: Levels): Upgrade[] {
  const pool = UPGRADES.filter((u) => lvl(l, u.id) < u.max);
  const picks: Upgrade[] = [];
  while (picks.length < 3 && pool.length) {
    const weights = pool.map((u): [Upgrade, number] => [u, u.id === "heart" ? 0.35 : 1]);
    const u = rng.weighted(weights);
    picks.push(u);
    pool.splice(pool.indexOf(u), 1);
  }
  return picks;
}

export type Drop = "multi" | "wide" | "slow" | "fire" | "laser" | "life";

export const DROPS: [Drop, number][] = [
  ["multi", 4],
  ["wide", 3],
  ["slow", 2],
  ["fire", 2],
  ["laser", 2],
  ["life", 0.6],
];

export function brickPoints(b: Brick): number {
  return b.kind === "steel" ? 30 : b.kind === "gold" ? 120 : b.kind === "bomb" ? 20 : 10 * b.max;
}

/** Paddle bounce: where on the paddle the ball lands sets the angle, up to 65 degrees off vertical. */
export function bounceAngle(offset: number): number {
  const o = Math.max(-1, Math.min(1, offset));
  return o * (65 * Math.PI) / 180;
}

/** Circle against box. Returns the push-out normal when they touch, else null. */
export function hitBox(x: number, y: number, rad: number, bx: number, by: number, bw: number, bh: number): [number, number] | null {
  const cx = Math.max(bx, Math.min(x, bx + bw));
  const cy = Math.max(by, Math.min(y, by + bh));
  const dx = x - cx;
  const dy = y - cy;
  if (dx * dx + dy * dy > rad * rad) return null;
  if (dx === 0 && dy === 0) {
    // Centre inside the box: push out along the shallowest side.
    const l = x - bx, r = bx + bw - x, t = y - by, b = by + bh - y;
    const m = Math.min(l, r, t, b);
    return m === l ? [-1, 0] : m === r ? [1, 0] : m === t ? [0, -1] : [0, 1];
  }
  return Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
}
