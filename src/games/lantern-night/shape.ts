import { FLIES, type EnemyKind } from "./enemies";
import { nightDef, type ShapeId } from "./nights";
import type { World } from "./world";
import type { Rand } from "../core/rng";

/**
 * Map shapes. The meadow is open; the other Nights fence the keeper in.
 *
 * Bridge: a stone deck along the y axis, BRIDGE_HW wide on each side of x = 0,
 * endless both ways. The keeper and every walking shadow stay on the deck;
 * flyers cross the water. Shadows on foot come from both ends of the bridge.
 *
 * Court: a walled square, COURT on each side of the centre, with a grid of
 * broken pillars that block the keeper and walking shadows (shots fly over
 * them). Shadows that would come from beyond a wall come from the other side.
 *
 * Every helper is a no-op on the open meadow, and none of them draws a random
 * number there, so Night 1 replays exactly as before.
 */

export const BRIDGE_HW = 240;
export const COURT = 1000;
export const PILLAR_R = 38;
export const PILLAR_GAP = 360;
/**
 * Pillars stand at the middles of grid cells, PILLAR_N cells each side of the
 * centre: at ±180 and ±540. The keeper starts between the four inner
 * ones, so the court reads as a court from the first second.
 */
const PILLAR_N = 2;
const PILLAR_MAX = (PILLAR_N - 0.5) * PILLAR_GAP;

export function shapeOf(w: World): ShapeId {
  return w.night && w.night > 1 ? nightDef(w.night).shape : "open";
}

/** The pillar a point is near enough to touch, if any (the grid is far wider than any body). */
export function pillarAt(x: number, y: number): [number, number] | null {
  const px = (Math.floor(x / PILLAR_GAP) + 0.5) * PILLAR_GAP;
  const py = (Math.floor(y / PILLAR_GAP) + 0.5) * PILLAR_GAP;
  if (Math.abs(px) > PILLAR_MAX || Math.abs(py) > PILLAR_MAX) return null;
  return [px, py];
}

/** Every pillar, for drawing. */
export const PILLARS: readonly (readonly [number, number])[] = (() => {
  const out: [number, number][] = [];
  for (let j = -PILLAR_N; j < PILLAR_N; j++) for (let i = -PILLAR_N; i < PILLAR_N; i++) out.push([(i + 0.5) * PILLAR_GAP, (j + 0.5) * PILLAR_GAP]);
  return out;
})();

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

/**
 * Keeps a body of radius r on the walkable ground: on the deck, inside the
 * walls, out of the pillars. slide nudges it round a pillar it pushes straight
 * into, so a crowd flows past instead of stalling behind the stone; pass its
 * sign to pick the side. Returns true when it touched something.
 */
export function hold(w: World, o: { x: number; y: number }, r: number, slide = 0): boolean {
  const s = shapeOf(w);
  if (s === "open") return false;
  if (s === "bridge") {
    const m = BRIDGE_HW - r;
    if (o.x > m) o.x = m;
    else if (o.x < -m) o.x = -m;
    else return false;
    return true;
  }
  const m = COURT - r;
  let hit = false;
  if (Math.abs(o.x) > m || Math.abs(o.y) > m) {
    o.x = clamp(o.x, -m, m);
    o.y = clamp(o.y, -m, m);
    hit = true;
  }
  const p = pillarAt(o.x, o.y);
  if (!p) return hit;
  const dx = o.x - p[0];
  const dy = o.y - p[1];
  const d = Math.hypot(dx, dy);
  const want = PILLAR_R + r;
  if (d >= want) return hit;
  const ux = d > 1e-6 ? dx / d : 1;
  const uy = d > 1e-6 ? dy / d : 0;
  o.x = p[0] + ux * want - uy * slide;
  o.y = p[1] + uy * want + ux * slide;
  return true;
}

/** A point moved onto walkable ground, for drops and shrines. */
export function onGround(w: World, x: number, y: number, r = 10): [number, number] {
  const o = { x, y };
  hold(w, o, r);
  return [o.x, o.y];
}

/** True for shadows the shape fences in: everything that walks. */
export function walks(k: EnemyKind): boolean {
  return !FLIES[k];
}

/**
 * Where a shadow of kind k comes in, just off screen. On the meadow this is
 * the old ring around the keeper, drawn the same way. ang aims it (a swarm's
 * side); on the bridge a walker takes the end of the bridge that side faces.
 */
export function entry(w: World, R: Rand, k: EnemyKind, ang?: number): [number, number] {
  const s = shapeOf(w);
  if (s === "bridge" && walks(k)) {
    const end = ang === undefined ? (R.next() < 0.5 ? -1 : 1) : Math.sin(ang) < 0 ? -1 : 1;
    const y = w.y + end * (w.viewR + 30 + R.next() * 40);
    const x = (R.next() * 2 - 1) * (BRIDGE_HW - 24);
    return [x, y];
  }
  const a = ang ?? R.next() * Math.PI * 2;
  const r = w.viewR + 30 + R.next() * 40;
  if (s !== "court") return [w.x + Math.cos(a) * r, w.y + Math.sin(a) * r];
  // The court: turn until the point is inside the walls, then step off any pillar.
  const m = COURT - 30;
  for (let i = 0; i < 12; i++) {
    const b = a + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 6);
    const x = w.x + Math.cos(b) * r;
    const y = w.y + Math.sin(b) * r;
    if (Math.abs(x) <= m && Math.abs(y) <= m) return onGround(w, x, y, 20);
  }
  return onGround(w, w.x + Math.cos(a) * r, w.y + Math.sin(a) * r, 20);
}

/** The arena's centre: where the keeper stands, moved so the whole ring fits on the ground. */
export function arenaAt(w: World, r: number): [number, number] {
  const s = shapeOf(w);
  if (s === "bridge") return [clamp(w.x, -(BRIDGE_HW - r), BRIDGE_HW - r), w.y];
  if (s === "court") {
    // Moved off the walls so most of the ring is yard, but never so far that
    // the keeper ends up outside it: in a corner the walls bound the ring's outer part.
    let x = clamp(w.x, -(COURT - r), COURT - r);
    let y = clamp(w.y, -(COURT - r), COURT - r);
    const d = Math.hypot(x - w.x, y - w.y);
    const most = r * 0.6;
    if (d > most) {
      x = w.x + ((x - w.x) / d) * most;
      y = w.y + ((y - w.y) / d) * most;
    }
    return [x, y];
  }
  return [w.x, w.y];
}
