import { nearest } from "./grid";
import { hit } from "./combat";
import { K, fx, pickupReach, type World } from "./world";
import { CINDER_EVERY, CINDER_REACH, CREST_EVERY, GLEAN_REACH, GLEAN_SWEEP, HUSH_EVERY, HUSH_HOLD, HUSH_R, cinderBite, palOf } from "./pals";

/**
 * The companion moth in a run (pals.ts says what each one is). Its flight is
 * World.pal, saved with the run, and it uses no random numbers, so a run plays
 * the same with or without a reload.
 */

/**
 * The moth in flight. x, y is where it is; cd counts down to its next act
 * (or, for the Crest, to its shield being ready). gx, gy is where it is
 * flying to when out on an errand, and tgt the shadow it hunts (-1 for none).
 * t is how long the current errand has run, so a chase that never lands gives up.
 */
export interface PalState {
  x: number;
  y: number;
  cd: number;
  tgt: number;
  gx?: number;
  gy?: number;
  t: number;
  /** -1 or 1: the way it faces. */
  f: number;
}

const HOME_SPEED = 8;
/** How long an errand may run before the moth comes home. */
const ERRAND_MAX = 0.8;

/** Where the moth rests: a slow loop above the keeper's shoulder. */
function home(w: World): [number, number] {
  const a = w.t * 1.7;
  return [w.x + Math.cos(a) * 24, w.y - 26 + Math.sin(a * 2) * 6];
}

function flyTo(s: PalState, x: number, y: number, speed: number, dt: number): number {
  const dx = x - s.x;
  const dy = y - s.y;
  const d = Math.hypot(dx, dy);
  if (d > 1) s.f = dx < 0 ? -1 : 1;
  if (d <= speed * dt) {
    s.x = x;
    s.y = y;
    return 0;
  }
  s.x += (dx / d) * speed * dt;
  s.y += (dy / d) * speed * dt;
  return d - speed * dt;
}

function rest(w: World, s: PalState, dt: number): void {
  const [hx, hy] = home(w);
  const k = Math.min(1, dt * HOME_SPEED);
  s.f = hx < s.x - 0.5 ? -1 : hx > s.x + 0.5 ? 1 : s.f;
  s.x += (hx - s.x) * k;
  s.y += (hy - s.y) * k;
}

/** One step of the companion. Does nothing in a run without one. */
export function stepPal(w: World, dt: number): void {
  const id = palOf(w.shop);
  if (!id || w.dead) return;
  if (!w.pal) {
    const [hx, hy] = home(w);
    w.pal = { x: hx, y: hy, cd: id === "crest" ? 0 : 1, tgt: -1, t: 0, f: 1 };
  }
  const s = w.pal;
  s.cd = Math.max(0, s.cd - dt);
  // A moth left far behind (a dash, a leap) catches up at once rather than crossing the map.
  if (Math.hypot(s.x - w.x, s.y - w.y) > 600) [s.x, s.y] = home(w);
  if (id === "gleaner") glean(w, s, dt);
  else if (id === "cinder") cinder(w, s, dt);
  else {
    if (id === "hush" && s.cd <= 0) hush(w, s);
    rest(w, s, dt);
  }
}

function glean(w: World, s: PalState, dt: number): void {
  if (s.gx === undefined || s.gy === undefined) {
    rest(w, s, dt);
    if (s.cd > 0) return;
    // The nearest gem to the keeper that is not already on its way in.
    const mag = pickupReach(w);
    let best = GLEAN_REACH * GLEAN_REACH;
    let gx = 0;
    let gy = 0;
    let found = false;
    for (const g of w.gems) {
      if (g.pull) continue;
      const d2 = (g.x - w.x) ** 2 + (g.y - w.y) ** 2;
      if (d2 <= mag * mag || d2 >= best) continue;
      best = d2;
      gx = g.x;
      gy = g.y;
      found = true;
    }
    s.cd = 0.25;
    if (!found) return;
    s.gx = gx;
    s.gy = gy;
    s.t = 0;
    return;
  }
  s.t += dt;
  // The keeper may have gathered the cluster on the way: then it looks again at once.
  const gx = s.gx;
  const gy = s.gy;
  if (!w.gems.some((g) => !g.pull && (g.x - gx) ** 2 + (g.y - gy) ** 2 < GLEAN_SWEEP * GLEAN_SWEEP)) {
    s.gx = s.gy = undefined;
    return;
  }
  if (flyTo(s, s.gx, s.gy, 380, dt) > 0 && s.t < ERRAND_MAX * 1.5) return;
  for (const g of w.gems) if ((g.x - s.x) ** 2 + (g.y - s.y) ** 2 < GLEAN_SWEEP * GLEAN_SWEEP) g.pull = true;
  fx(w, s.x, s.y, 5, "#ffd36b", 60, 2);
  s.gx = s.gy = undefined;
  s.cd = 0.6;
}

function cinder(w: World, s: PalState, dt: number): void {
  if (s.tgt < 0) {
    rest(w, s, dt);
    if (s.cd > 0) return;
    const e = nearest(w, w.x, w.y, CINDER_REACH);
    if (!e) {
      s.cd = 0.2;
      return;
    }
    s.tgt = e.id;
    s.t = 0;
    return;
  }
  s.t += dt;
  const e = w.enemies.find((x) => x.id === s.tgt && x.hp > 0);
  if (!e || s.t > ERRAND_MAX) {
    s.tgt = -1;
    s.cd = 0.3;
    return;
  }
  if (flyTo(s, e.x, e.y - e.r * 0.4, 520, dt) > e.r * 0.6 + 4) return;
  hit(w, e, cinderBite(K.st.might, w.level), 4, w.x, w.y, false);
  fx(w, s.x, s.y, 6, "#ff7a45", 80, 2);
  s.tgt = -1;
  // The flight out counts toward the wait, so a far target is still bitten about once a second.
  s.cd = Math.max(0, CINDER_EVERY - s.t);
}

function hush(w: World, s: PalState): void {
  let any = false;
  for (const e of w.enemies) {
    if (e.hp <= 0 || (e.x - w.x) ** 2 + (e.y - w.y) ** 2 > HUSH_R * HUSH_R) continue;
    e.slow = Math.max(e.slow ?? 0, HUSH_HOLD);
    any = true;
  }
  // No shadow near: it waits, pulse ready, rather than spend it on nothing.
  if (!any) return;
  s.cd = HUSH_EVERY;
  w.rings.push({ k: "skill", x: w.x, y: w.y, r: 0, max: HUSH_R, spd: 380, dmg: 0, knock: 0, hits: [], life: 1, c: "#a9c8ff" });
}

/**
 * The Crest Moth's shield, asked before a hit lands. True when it took the
 * hit: the keeper is spared it and gets the usual short grace.
 */
export function palGuard(w: World): boolean {
  const s = w.pal;
  if (!s || s.cd > 0 || palOf(w.shop) !== "crest") return false;
  s.cd = CREST_EVERY;
  w.inv = 0.45;
  fx(w, s.x, s.y, 10, "#fff1c4", 120, 3);
  w.rings.push({ k: "skill", x: w.x, y: w.y, r: 0, max: 46, spd: 260, dmg: 0, knock: 0, hits: [], life: 1, c: "#fff1c4" });
  w.ev.push({ t: "guard" });
  return true;
}

/** The Crest's shield is up: drawn as a ring on the moth and counted in the HUD. */
export const crestReady = (w: World) => palOf(w.shop) === "crest" && !!w.pal && w.pal.cd <= 0;
