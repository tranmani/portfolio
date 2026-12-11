import type { Rand } from "../core/rng";

/**
 * Brickwild's rules that need no screen: stage layouts, brick kinds and the
 * upgrade pool. All of it is seeded, so the daily run gives every player the
 * same walls and the same upgrade offers.
 */
export const W = 360;
export const H = 600;
export const BCOLS = 12;
export const BW = W / BCOLS;
export const BH = 15;
export const TOP = 64;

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

const PATTERNS: ((c: number, r: number, rows: number, rng: Rand) => boolean)[] = [
  () => true,
  (c, r) => (c + r) % 2 === 0 || r % 3 === 0,
  (c, r, rows) => Math.abs(c - 5.5) < rows - r + 1,
  (c, r) => r % 2 === 0 || c % 3 === 1,
  (c, r, rows) => Math.abs(c - 5.5) > r - 1 || r === rows - 1,
  (c) => c !== 2 && c !== 9,
  (c, r) => !((c === 5 || c === 6) && r > 1),
  (c, r) => Math.hypot(c - 5.5, (r - 3) * 1.6) < 6,
  (_c, r, rows, rng) => rng.chance(0.75) || r === 0 || r === rows - 1,
];

/** Builds the wall for a stage. Layouts are mirrored left to right so they read as designed. */
export function makeStage(rng: Rand, stage: number): Brick[] {
  const boss = isBoss(stage);
  const rows = boss ? 3 : Math.min(12, 5 + Math.floor(stage / 2));
  const pat = PATTERNS[boss || stage === 1 ? 0 : rng.int(1, PATTERNS.length - 1)]!;
  const tough = Math.min(4, 1 + Math.floor(stage / 4));
  const steelP = boss ? 0.25 : Math.min(0.22, 0.02 + stage * 0.012);
  const bombP = 0.05;
  const goldP = 0.03;
  const out: Brick[] = [];
  const top = boss ? 6 : 0;
  for (let r = 0; r < rows; r++) {
    const kinds: (Kind | null)[] = [];
    const hps: number[] = [];
    for (let c = 0; c < BCOLS / 2; c++) {
      if (!pat(c, r, rows, rng)) {
        kinds.push(null);
        hps.push(0);
        continue;
      }
      const roll = rng.next();
      const kind: Kind = roll < steelP ? "steel" : roll < steelP + bombP ? "bomb" : roll < steelP + bombP + goldP ? "gold" : "plain";
      kinds.push(kind);
      hps.push(kind === "steel" ? 3 + Math.floor(stage / 6) : kind === "plain" ? 1 + Math.min(tough - 1, Math.floor(((rows - r) / rows) * tough)) : 1);
    }
    for (let c = 0; c < BCOLS; c++) {
      const m = c < BCOLS / 2 ? c : BCOLS - 1 - c;
      const kind = kinds[m];
      if (!kind) continue;
      out.push({ c, r: r + top, kind, hp: hps[m]!, max: hps[m]!, flash: 0 });
    }
  }
  if (!out.length) out.push({ c: 5, r: 0, kind: "plain", hp: 1, max: 1, flash: 0 });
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
  { id: "wide", name: "Wide paddle", text: "Paddle 15% wider.", max: 4 },
  { id: "twin", name: "Twin serve", text: "Every serve starts with one more ball.", max: 2 },
  { id: "power", name: "Heavy ball", text: "Balls deal one more damage.", max: 3 },
  { id: "laser", name: "Paddle lasers", text: "The paddle fires on its own. More levels fire faster.", max: 3 },
  { id: "magnet", name: "Magnet", text: "Balls stick to the paddle. Tap to fire them where you aim.", max: 1 },
  { id: "blast", name: "Volatile", text: "Broken bricks have a 12% chance to blow up their neighbours.", max: 3 },
  { id: "lucky", name: "Lucky", text: "Bricks drop power-ups more often.", max: 3 },
  { id: "net", name: "Safety net", text: "A net saves one falling ball each stage.", max: 2 },
  { id: "split", name: "Splitter", text: "Hitting a brick has a 6% chance to split the ball.", max: 3 },
  { id: "pierce", name: "Drill", text: "Balls punch through bricks they break, 15% of the time.", max: 3 },
  { id: "calm", name: "Calm", text: "Balls fly 8% slower.", max: 2 },
  { id: "heart", name: "Spare heart", text: "One more heart, right now.", max: 9 },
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
