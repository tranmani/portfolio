import { moonMods, type EnemyKind } from "./content";
import { BRIDGE_HW, COURT, hold, shapeOf } from "./shape";
import { spawn } from "./spawn";
import type { Rand } from "../core/rng";
import { edictMods } from "./weekly";
import type { Enemy, World } from "./world";

/**
 * Formations (rules generation 6): night events where the shadows keep a
 * shape instead of running straight at the keeper.
 *
 * - Wall: a line of shades marches straight across, with one gap to slip through.
 * - Spiral: two arms of wisps turn round a point as they close in.
 * - Box: a square of shades shrinks round the keeper, one side left open.
 *
 * Each fits the map: on the bridge the wall and the box come along the deck,
 * and in the court nothing is placed beyond the walls. A shadow leaves its
 * formation when it gets close (spiral and box) and then hunts as usual; a
 * wall marches on until it is far behind, then fades like a bat.
 */

export interface Formation {
  k: "wall" | "spiral" | "box";
  /** The centre a spiral turns round or a box closes on. */
  x: number;
  y: number;
  /** A spiral's turn direction, 1 or -1. */
  s: number;
}

const WALL_SPEED = 58;
const WALL_STEP = 28;
const WALL_GAP = 76;
const SPIRAL_IN = 44;
const SPIRAL_TURN = 64;
const BOX_SPEED = 52;
/** A spiral or box shadow this close to the centre breaks off and hunts. */
const BREAK = 56;

const inCourt = (x: number, y: number) => Math.abs(x) <= COURT - 24 && Math.abs(y) <= COURT - 24;

/**
 * How far out a formation starts. Off screen where the map allows; in the
 * court on a very large screen the walls are nearer than the screen's edge,
 * so the formation starts inside the yard where it would otherwise land
 * beyond the walls and spawn nobody.
 */
const COURT_REACH = 640;
function reach(w: World): number {
  return shapeOf(w) === "court" ? Math.min(w.viewR, COURT_REACH) : w.viewR;
}

/** One shadow of a formation. A wall marches at its own pace; the others keep their own speed for when they break off. */
function member(w: World, k: EnemyKind, x: number, y: number, f: Formation, march = 0): Enemy | null {
  if (shapeOf(w) === "court" && !inCourt(x, y)) return null;
  const e = spawn(w, k, x, y);
  e.fm = f;
  if (march) e.spd = march * moonMods(w.moon).speed * edictMods(w).speed;
  hold(w, e, e.r);
  return e;
}

/**
 * The stretch [lo, hi] of the line p(o) = (cx - hy*o, cy + hx*o) that lies
 * inside the court, within [-half, half]. Empty when lo > hi.
 */
function courtSpan(cx: number, cy: number, hx: number, hy: number, half: number): [number, number] {
  const c = COURT - 24;
  let lo = -half;
  let hi = half;
  for (const [p, d] of [[cx, -hy], [cy, hx]] as const) {
    if (Math.abs(d) < 1e-9) {
      if (Math.abs(p) > c) return [1, 0];
      continue;
    }
    const a = (-c - p) / d;
    const b = (c - p) / d;
    lo = Math.max(lo, Math.min(a, b));
    hi = Math.min(hi, Math.max(a, b));
  }
  return [lo, hi];
}

/** A wall of shades marching across, with one gap. */
export function wall(w: World, R: Rand): void {
  const k: EnemyKind = w.t > 600 ? "wraith" : "shade";
  const shape = shapeOf(w);
  const bridge = shape === "bridge";
  // On the bridge it comes down the deck from one end; elsewhere from any side.
  let a = bridge ? (R.next() < 0.5 ? Math.PI / 2 : -Math.PI / 2) : R.next() * Math.PI * 2;
  const back = reach(w) + 30;
  // Short enough that its ends start inside the distance where far shadows are culled (sim.ts).
  const half = bridge ? BRIDGE_HW - 14 : reach(w) * 0.75;
  let lo = -half;
  let hi = half;
  if (shape === "court") {
    // Near a wall or a corner the drawn side may lie beyond the court. Of
    // sixteen turns, march in from the one with the most line inside: in a
    // corner that is the one along the diagonal, the only one with room for a gap.
    let best = -Infinity;
    const a0 = a;
    for (let q = 0; q < 16; q++) {
      const b = a0 + (q * Math.PI) / 8;
      const span = courtSpan(w.x - Math.cos(b) * back, w.y - Math.sin(b) * back, Math.cos(b), Math.sin(b), half);
      if (span[1] - span[0] > best + 1e-6) [best, a, lo, hi] = [span[1] - span[0], b, span[0], span[1]];
    }
  }
  const hx = Math.cos(a);
  const hy = Math.sin(a);
  const cx = (bridge ? 0 : w.x) - hx * back;
  const cy = w.y - hy * back;
  // The gap lies in the middle half of the stretch that is on the ground,
  // with at least one shade on each side of it, so it is a gap and not an open end.
  const edge = WALL_GAP / 2 + 10 + WALL_STEP;
  if (hi - lo < 2 * edge) {
    spiral(w, R);
    return;
  }
  const gap = Math.min(hi - edge, Math.max(lo + edge, (lo + hi) / 2 + ((R.next() * 2 - 1) * (hi - lo)) / 4));
  const f: Formation = { k: "wall", x: 0, y: 0, s: 0 };
  for (let o = lo; o <= hi; o += WALL_STEP) {
    if (Math.abs(o - gap) < WALL_GAP / 2 + 10) continue;
    const e = member(w, k, cx - hy * o, cy + hx * o, f, WALL_SPEED);
    if (!e) continue;
    e.dx = hx;
    e.dy = hy;
  }
  w.ev.push({ t: "event", text: "A wall of shadows sweeps in! Find the gap" });
}

/** Two arms of wisps turning in on where the keeper stood. */
export function spiral(w: World, R: Rand): void {
  const k: EnemyKind = w.t > 480 ? "wraith" : "wisp";
  const s = R.next() < 0.5 ? 1 : -1;
  const b = R.next() * Math.PI * 2;
  const f: Formation = { k: "spiral", x: w.x, y: w.y, s };
  for (let arm = 0; arm < 2; arm++) {
    for (let j = 0; j < 14; j++) {
      const r = reach(w) + 10 + j * 16;
      const a = b + arm * Math.PI - j * 0.3 * s;
      member(w, k, w.x + Math.cos(a) * r, w.y + Math.sin(a) * r, f);
    }
  }
  w.ev.push({ t: "event", text: "The shadows spiral in!" });
}

/** A square of shades closing on the keeper, one side left with a gap. */
export function box(w: World, R: Rand): void {
  const k: EnemyKind = w.t > 480 ? "wraith" : "shade";
  const f: Formation = { k: "box", x: w.x, y: w.y, s: 0 };
  const bridge = shapeOf(w) === "bridge";
  const h = reach(w) * 0.8;
  const n = 18;
  const step = (2 * h) / n;
  // Sides: 0 top, 1 right, 2 bottom, 3 left; place i of a side runs from one
  // corner up to (not including) the next, so a corner is placed once.
  const at = (side: number, i: number): [number, number] => {
    const t = -h + i * step;
    return side === 0 ? [w.x + t, w.y - h] : side === 1 ? [w.x + h, w.y + t] : side === 2 ? [w.x - t, w.y + h] : [w.x - h, w.y - t];
  };
  // The places of each side that are on the ground. On the bridge only the two
  // sides across the deck exist, cut at the rails; in the court the walls may cut a side.
  const court = shapeOf(w) === "court";
  const fits: number[][] = [0, 1, 2, 3].map((side) => {
    if (bridge && side % 2) return [];
    const all = Array.from({ length: n }, (_, i) => i);
    if (court) return all.filter((i) => inCourt(...at(side, i)));
    return bridge ? all.filter((i) => Math.abs(at(side, i)[0]) <= BRIDGE_HW - 12) : all;
  });
  // The gap goes on a side with room for it and some wall either side; it sits
  // in the middle of the part of that side that is on the ground.
  let sides = [0, 1, 2, 3].filter((sd) => fits[sd]!.length >= 8);
  if (!sides.length) sides = [0, 1, 2, 3].filter((sd) => fits[sd]!.length > 0);
  const open = sides[Math.floor(R.next() * sides.length)]!;
  const run = fits[open]!;
  const gapAt = run.length ? run[Math.floor(run.length / 2)]! : n / 2;
  for (let side = 0; side < 4; side++) {
    for (const i of fits[side]!) {
      // Four places are left out: two before the middle one, it, and one after.
      if (side === open && i >= gapAt - 2 && i <= gapAt + 1) continue;
      member(w, k, ...at(side, i), f);
    }
  }
  w.ev.push({ t: "event", text: "Boxed in! Find the gap" });
}

/**
 * A formation shadow's velocity, or null once it has broken off to hunt.
 * Spirals and boxes are velocity fields round their centre, so knockback
 * still moves them and they drift back into shape on their own.
 */
export function formMove(w: World, e: Enemy): [number, number] | null {
  const f = e.fm!;
  if (f.k === "wall") return [e.dx * e.spd, e.dy * e.spd];
  const px = e.x - f.x;
  const py = e.y - f.y;
  // Restless hurries every shape, not just the shadows that hunt alone.
  const sp = moonMods(w.moon).speed * edictMods(w).speed;
  if (f.k === "spiral") {
    const d = Math.hypot(px, py);
    if (d < BREAK) return brk(e);
    const ux = px / d;
    const uy = py / d;
    return [(-ux * SPIRAL_IN - uy * f.s * SPIRAL_TURN) * sp, (-uy * SPIRAL_IN + ux * f.s * SPIRAL_TURN) * sp];
  }
  if (shapeOf(w) === "bridge") {
    if (Math.abs(py) < BREAK) return brk(e);
    return [0, -Math.sign(py) * BOX_SPEED * sp];
  }
  // The square shrinks evenly: every shadow heads for the centre, the corners a little faster.
  const c = Math.max(Math.abs(px), Math.abs(py));
  if (c < BREAK) return brk(e);
  return [(-px / c) * BOX_SPEED * sp, (-py / c) * BOX_SPEED * sp];
}

function brk(e: Enemy): null {
  e.fm = undefined;
  return null;
}
