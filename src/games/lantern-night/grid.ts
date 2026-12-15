import type { World, Enemy } from "./world";

/**
 * The spatial grid over the area around the keeper, so a hit or a push only
 * looks at the shadows close by, plus the small helpers the step loop reuses.
 */

const CELL = 48;
const SPAN = 36;
const heads = new Int32Array(SPAN * SPAN);
let nexts = new Int32Array(512);
let gx0 = 0;
let gy0 = 0;

export function buildGrid(w: World): void {
  heads.fill(-1);
  if (nexts.length < w.enemies.length) nexts = new Int32Array(w.enemies.length * 2);
  gx0 = Math.floor(w.x / CELL) - SPAN / 2;
  gy0 = Math.floor(w.y / CELL) - SPAN / 2;
  for (let i = 0; i < w.enemies.length; i++) {
    const e = w.enemies[i]!;
    const cx = Math.floor(e.x / CELL) - gx0;
    const cy = Math.floor(e.y / CELL) - gy0;
    if (cx < 0 || cy < 0 || cx >= SPAN || cy >= SPAN) continue;
    const c = cy * SPAN + cx;
    nexts[i] = heads[c]!;
    heads[c] = i;
  }
}

/** Calls fn for every live shadow whose body may touch the circle. */
export function near(w: World, x: number, y: number, r: number, fn: (e: Enemy) => void): void {
  const pad = 48;
  const c0 = Math.max(0, Math.floor((x - r - pad) / CELL) - gx0);
  const c1 = Math.min(SPAN - 1, Math.floor((x + r + pad) / CELL) - gx0);
  const r0 = Math.max(0, Math.floor((y - r - pad) / CELL) - gy0);
  const r1 = Math.min(SPAN - 1, Math.floor((y + r + pad) / CELL) - gy0);
  for (let cy = r0; cy <= r1; cy++) {
    for (let cx = c0; cx <= c1; cx++) {
      let i = heads[cy * SPAN + cx]!;
      while (i >= 0) {
        const e = w.enemies[i]!;
        if (e.hp > 0) {
          const d = r + e.r;
          const dx = e.x - x;
          const dy = e.y - y;
          if (dx * dx + dy * dy <= d * d) fn(e);
        }
        i = nexts[i]!;
      }
    }
  }
}

// Predicates for compact(), made once so the hot loop allocates nothing.
export const aliveLife = (x: { life: number }) => x.life > 0;
export const aliveHp = (x: { hp: number }) => x.hp > 0;
export const aliveT = (x: { t: number }) => x.t > 0;
export const aliveV = (x: { v: number }) => x.v > 0;

/** Pushes one shadow off its neighbours. The same walk as near(), without a closure per shadow. */
export function separate(w: World, e: Enemy): void {
  const r = e.r * 0.6;
  const pad = 48;
  const c0 = Math.max(0, Math.floor((e.x - r - pad) / CELL) - gx0);
  const c1 = Math.min(SPAN - 1, Math.floor((e.x + r + pad) / CELL) - gx0);
  const r0 = Math.max(0, Math.floor((e.y - r - pad) / CELL) - gy0);
  const r1 = Math.min(SPAN - 1, Math.floor((e.y + r + pad) / CELL) - gy0);
  for (let cy = r0; cy <= r1; cy++) {
    for (let cx = c0; cx <= c1; cx++) {
      let i = heads[cy * SPAN + cx]!;
      while (i >= 0) {
        const o = w.enemies[i]!;
        i = nexts[i]!;
        if (o === e || o.hp <= 0 || o.k === "bat") continue;
        const ox = e.x - o.x;
        const oy = e.y - o.y;
        const reach = r + o.r;
        const d2 = ox * ox + oy * oy;
        if (d2 > reach * reach) continue;
        const od = Math.sqrt(d2) || 0.01;
        const push = (e.r + o.r - od) * 0.25;
        if (push > 0) {
          e.x += (ox / od) * push;
          e.y += (oy / od) * push;
        }
      }
    }
  }
}

export function nearest(w: World, x: number, y: number, maxR: number, skip: number[] = []): Enemy | null {
  let best: Enemy | null = null;
  let bd = maxR * maxR;
  for (const e of w.enemies) {
    if (e.hp <= 0 || skip.includes(e.id)) continue;
    const d = (e.x - x) ** 2 + (e.y - y) ** 2;
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  return best;
}
