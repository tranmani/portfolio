import { TOUGH_GEN, type Offer, type WStat } from "./content";
import { near, nearest } from "./grid";
import { K, R, fx, statsOf, weaponNow, type Beam, type Enemy, type World } from "./world";
import { hit } from "./combat";
import { capPatches, shoot } from "./weapons";
import { onGround } from "./shape";

/**
 * The second arsenal (generation 7): Storm Jar, Moonbeam, Moon Pool and Paper
 * Seals, with the bonds that tie them to the first eight weapons. Kept apart
 * from weapons.ts, which fires these through the same cooldown loop.
 */

/** How far the Storm Jar reaches for its first target. */
const STORM_REACH = 240;
/** Radius of an evolved bolt's shock around each target, and the share of DMG it deals. */
const SHOCK_R = 26;
const SHOCK_DMG = 0.4;
/** A bolt's path stays on screen this long. */
const ZAP_LIFE = 0.18;
/** How far the Moon Pool throws, and how often a pool and a beam deal damage. */
const POOL_REACH = 240;
const BEAM_TICK = 0.2;
/** A root or boss slow from an evolved Moon Pool, in seconds. */
const STILL_ROOT = 1.5;
/** Movement left to a shadow standing in a Moon Pool; a boss keeps more. */
export const POOL_SLOW = 0.6;
export const POOL_BOSS_SLOW = 0.85;
/** How long one pool tick keeps a shadow slowed: a little over the 0.4 s tick, so the slow never flickers. */
export const POOL_HOLD = 0.45;
/** Distance of the Paper Seals from the keeper, and how close a body or shot must come to set one off. */
export const SEAL_R = 46;
const SEAL_TOUCH = 8;

/** Fires one of the four later weapons when its cooldown comes round. Paper Seals are stepped every tick instead (stepSeals). */
export function fireArsenal(w: World, id: "storm" | "beam" | "pool", s: WStat, awake: boolean): void {
  if (id === "storm") {
    const taken: number[] = [];
    for (let i = 0; i < s.count; i++) {
      // Each bolt looks for its own first target; once there are none left, the rest strike the nearest again.
      const t = nearest(w, w.x, w.y, STORM_REACH, taken) ?? nearest(w, w.x, w.y, STORM_REACH);
      if (!t) break;
      taken.push(t.id);
      bolt(w, w.x, w.y - 10, t, s.pierce, s.area, s.dmg, awake, true);
    }
  } else if (id === "beam") {
    // Generation 13 keeps a big-Area Moon Cross on the screen: the reach grows slowly past
    // BEAM_SOFT, and a volley ends by the time the next one fires, so two never stack.
    const g13 = w.gen >= TOUGH_GEN;
    const len = g13 ? beamReach(s.area) : s.area;
    const life = g13 ? Math.min(s.dur, s.cd) : s.dur;
    const [dmg, every] = g13 ? beamPace(life, s.dmg) : [s.dmg, undefined];
    const wd = beamWidth(len);
    const t = nearest(w, w.x, w.y, len);
    const a0 = t ? Math.atan2(t.y - (w.y - 8), t.x - w.x) : Math.atan2(w.fy0, w.fx0);
    // The first beam is on the target; the rest fan out to either side in turn.
    for (let i = 0; i < s.count; i++) addBeam(w, { a: a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * BEAM_FAN, len, wd, dmg, life, tick: 0, every });
    // Moon Cross: three more beams square off the main one.
    if (awake) for (let i = 1; i < 4; i++) addBeam(w, { a: a0 + (i * Math.PI) / 2, len, wd, dmg, life, tick: 0, every }, false);
  } else {
    const cand: Enemy[] = [];
    near(w, w.x, w.y, POOL_REACH, (e) => cand.push(e));
    const struck: Enemy[] = [];
    for (let i = 0; i < s.count; i++) {
      if (cand.length) {
        const e = cand.splice(Math.floor(R.next() * cand.length), 1)[0]!;
        struck.push(e);
        dropPool(w, e.x, e.y, s.area, s.dmg, s.dur, awake);
        continue;
      }
      // Fewer shadows than jars (a lone boss): the extra jars land in a ring around
      // the ones already hit, overlapping their pools, so every upgrade still counts.
      if (!struck.length) break;
      const e = struck[i % struck.length]!;
      const a = R.next() * Math.PI * 2;
      const [x, y] = onGround(w, e.x + Math.cos(a) * s.area * POOL_SPREAD, e.y + Math.sin(a) * s.area * POOL_SPREAD, 6);
      dropPool(w, x, y, s.area, s.dmg, s.dur, false);
    }
  }
}

/** How far from its target an extra Moon Pool lands, as a share of the pool's radius. */
const POOL_SPREAD = 0.9;

/** Beams alive at once: room for two overlapping full Moon Cross volleys and Mirror Seal beams. */
const BEAM_CAP = 40;
/** Radians between the beams of one Moonbeam volley. */
const BEAM_FAN = 0.32;

/** Generation 13: the Moonbeam reach past which extra Area adds only a quarter as much length. */
export const BEAM_SOFT = 220;

/** A Moonbeam's length on generation 13 for its Area: in full up to BEAM_SOFT, then a quarter of the rest. */
export function beamReach(area: number): number {
  return area <= BEAM_SOFT ? area : BEAM_SOFT + (area - BEAM_SOFT) / 4;
}

/**
 * Generation 13: what a Moonbeam level-up card's Length or Duration really adds in this run,
 * when the reach soft cap or the cooldown cap takes some of it. Empty when the card is exact.
 */
export function beamCapNote(w: World, o: Offer): string {
  if (w.gen < TOUGH_GEN || o.t !== "weapon" || o.id !== "beam" || o.level <= 1) return "";
  const st = statsOf(w);
  const a = weaponNow(w, "beam", st);
  const b = weaponNow({ ...w, weapons: { ...w.weapons, beam: o.level } }, "beam", st);
  let note = "";
  const rawLen = b.area - a.area;
  const len = beamReach(b.area) - beamReach(a.area);
  if (rawLen - len > 0.5) note += ` Past the length cap that is only +${Math.round(len)}.`;
  const rawLife = b.dur - a.dur;
  const life = Math.min(b.dur, b.cd) - Math.min(a.dur, a.cd);
  if (rawLife > 0.01 && rawLife - life > 0.01) {
    note += life < 0.01 ? " A beam already lasts until the next volley, so the longer duration adds nothing now." : ` A beam ends at the next volley, so it lasts only +${life.toFixed(2)}s longer.`;
  }
  return note;
}

/**
 * Generation 13: the damage per tick and the seconds between ticks for a Moonbeam that lives
 * `life` seconds. A volley deals the damage of life / BEAM_TICK + 0.5 ticks, so its total grows
 * smoothly with its life instead of in whole ticks. Without this, a cooldown upgrade that
 * shortened the life could drop a whole tick and lower the beam's damage per second.
 * The ticks are spread so the last one lands half a tick before the beam ends.
 */
export function beamPace(life: number, dmg: number): [number, number] {
  const share = life / BEAM_TICK + 0.5;
  const n = Math.max(1, Math.round(share));
  return [(dmg * share) / n, life / (n - 0.5)];
}

/** A Moonbeam's half-width for its length: longer beams are a little thicker. */
function beamWidth(len: number): number {
  return 7 + len * 0.035;
}

/**
 * Lightning from (x0, y0) to first, then jumps to the nearest enemy not yet hit,
 * up to `jumps` times within `reach`. Conductor adds jumps once the bolt strikes
 * a shadow in a Moon Pool (main bolts only, so a Charged Swarm spark stays one jump).
 * skip lists shadows the bolt must not jump to, such as the one a firefly just hit.
 */
export function bolt(w: World, x0: number, y0: number, first: Enemy, jumps: number, reach: number, dmg: number, shock: boolean, main: boolean, skip: number[] = []): void {
  const hits = [...skip, first.id];
  const p = [x0, y0];
  let e = first;
  let px = x0;
  let py = y0;
  let left = jumps;
  let conductor = main ? (K.bp.conductor ?? 0) : 0;
  for (;;) {
    p.push(e.x, e.y);
    hit(w, e, dmg, 6, px, py);
    if (shock) {
      const c = e;
      near(w, c.x, c.y, SHOCK_R, (o) => {
        if (o !== c) hit(w, o, dmg * SHOCK_DMG, 0, c.x, c.y, false);
      });
    }
    if (conductor && inPool(w, e)) {
      left += 2 * conductor;
      conductor = 0;
    }
    if (left-- <= 0) break;
    const n = nearest(w, e.x, e.y, reach, hits);
    if (!n) break;
    hits.push(n.id);
    px = e.x;
    py = e.y;
    e = n;
  }
  const z = (w.zaps ??= []);
  if (z.length < 40) z.push({ p, life: ZAP_LIFE });
  fx(w, e.x, e.y, 3, "#cfeaff", 80, 2);
}

/** True when a shadow stands in a Moon Pool. */
function inPool(w: World, e: Enemy): boolean {
  for (const p of w.patches) if (p.pl && (p.x - e.x) ** 2 + (p.y - e.y) ** 2 <= (p.r + e.r) ** 2) return true;
  return false;
}

/** A Moonbeam, and the Light Arrows bond loosing arrows along it. */
function addBeam(w: World, b: Beam, arrows = true): void {
  const list = (w.beams ??= []);
  if (list.length >= BEAM_CAP) list.shift();
  list.push(b);
  const la = arrows ? (K.bp.lightarrows ?? 0) : 0;
  if (la) {
    const ar = weaponNow(w, "arrows", K.st);
    const n = 3 * la;
    const x = b.x ?? w.x;
    const y = b.y ?? w.y;
    for (let i = 0; i < n; i++) shoot(w, "arrow", b.a + (i - (n - 1) / 2) * 0.06, ar.speed, ar.dmg, ar.dur, ar.pierce, 4, x, y);
  }
}

/** Moonbeams turn, follow the keeper and burn what they cross every tick. */
export function stepBeams(w: World, dt: number): void {
  const list = w.beams;
  if (!list?.length) return;
  for (const b of list) {
    b.life -= dt;
    b.tick -= dt;
    if (b.tick > 0 || b.life <= 0) continue;
    b.tick += b.every ?? BEAM_TICK;
    const [x0, y0] = beamFrom(w, b);
    const ux = Math.cos(b.a);
    const uy = Math.sin(b.a);
    const mx = x0 + (ux * b.len) / 2;
    const my = y0 + (uy * b.len) / 2;
    near(w, mx, my, b.len / 2 + b.wd, (e) => {
      // Distance from the shadow to the beam's line, measured only along its length.
      const t = Math.max(0, Math.min(b.len, (e.x - x0) * ux + (e.y - y0) * uy));
      const d = Math.hypot(e.x - (x0 + ux * t), e.y - (y0 + uy * t));
      if (d <= b.wd + e.r) hit(w, e, b.dmg, 3, x0, y0);
    });
  }
  w.beams = list.filter((b) => b.life > 0);
}

/** Where a beam starts: its own point, or the keeper's lantern. */
export function beamFrom(w: World, b: Beam): [number, number] {
  return [b.x ?? w.x, b.y ?? w.y - 8];
}

export function stepZaps(w: World, dt: number): void {
  if (!w.zaps?.length) return;
  for (const z of w.zaps) z.life -= dt;
  w.zaps = w.zaps.filter((z) => z.life > 0);
}

/**
 * A Moon Pool: damage every 0.4 s and a slow on what stands in it (stepGround).
 * Still Water roots the shadows it lands on; a boss is only slowed.
 */
export function dropPool(w: World, x: number, y: number, r: number, dmg: number, life: number, root: boolean): void {
  w.patches.push({ x, y, r, dmg, life, tick: 0, pl: true });
  capPatches(w, "pl", 24);
  w.rings.push({ k: "boom", x, y, r: 4, max: r, spd: r * 6, dmg: 0, knock: 0, hits: [], life: 1, c: "#9fd0ff" });
  if (!root) return;
  near(w, x, y, r, (e) => {
    if (e.boss) e.slow = Math.max(e.slow ?? 0, STILL_ROOT);
    else e.root = Math.max(e.root ?? 0, STILL_ROOT);
  });
}

/** Star Pool: a Falling Star impact leaves a Moon Pool, small until both weapons are evolved. */
export function starPool(w: World, x: number, y: number): void {
  const p = K.bp.starpool;
  if (!p) return;
  const s = weaponNow(w, "pool", K.st);
  dropPool(w, x, y, s.area * (p > 1 ? 1 : 0.6), s.dmg, s.dur * (p > 1 ? 1 : 0.6), false);
}

/** Where seal i of n hovers now. */
export function sealAt(w: World, i: number, n: number): [number, number] {
  const a = (w.seal?.a ?? 0) + (i / n) * Math.PI * 2;
  return [w.x + Math.cos(a) * SEAL_R, w.y + Math.sin(a) * SEAL_R];
}

/**
 * Paper Seals circle the keeper. A ready seal bursts when a shadow touches it
 * or an enemy shot reaches it (the shot is spent), then comes back after the cooldown.
 */
export function stepSeals(w: World, s: WStat, dt: number): void {
  const st = (w.seal ??= { a: 0, cd: [] });
  st.a += s.speed * dt;
  while (st.cd.length < s.count) st.cd.push(0);
  for (let i = 0; i < s.count; i++) {
    if (st.cd[i]! > 0) {
      // A cooldown that shrank since the burst (Shrine Seals, Clean Oil) applies at once.
      st.cd[i] = Math.max(0, Math.min(s.cd, st.cd[i]!) - dt);
      continue;
    }
    const [x, y] = sealAt(w, i, s.count);
    let touched = false;
    near(w, x, y, SEAL_TOUCH, () => (touched = true));
    for (const sh of w.shots) {
      if (sh.k !== "orb" || sh.dmg <= 0 || (sh.x - x) ** 2 + (sh.y - y) ** 2 > (sh.r + SEAL_TOUCH) ** 2) continue;
      sh.dmg = 0;
      sh.life = 0;
      touched = true;
      // One seal spends one shot: a boss's whole ring must not vanish into a single seal.
      break;
    }
    if (!touched) continue;
    st.cd[i] = s.cd;
    burst(w, x, y, s);
  }
}

/** A Mirror Seal beam is this share of a Moonbeam's length. */
const MIRROR_LEN = 0.8;

function burst(w: World, x: number, y: number, s: WStat): void {
  near(w, x, y, s.area, (e) => hit(w, e, s.dmg, s.knock, x, y));
  w.rings.push({ k: "boom", x, y, r: 4, max: s.area, spd: s.area * 7, dmg: 0, knock: 0, hits: [], life: 1, c: "#ffe9b8" });
  fx(w, x, y, 6, "#fff4d6", 110, 2);
  const m = K.bp.mirror;
  if (!m) return;
  const b = weaponNow(w, "beam", K.st);
  // The same reach as the keeper's own beams, so the bond does not bypass generation 13's soft cap.
  const reach = w.gen >= TOUGH_GEN ? beamReach(b.area) : b.area;
  const len = reach * MIRROR_LEN;
  const t = nearest(w, x, y, len);
  if (!t) return;
  const a = Math.atan2(t.y - y, t.x - x);
  // The first beam is on the target; an evolved pair adds one just beside it.
  for (let i = 0; i < m; i++) addBeam(w, { a: a + i * 0.3, len, wd: beamWidth(reach), dmg: b.dmg, life: 0.6, tick: 0, x, y }, false);
}

/** Temple Bell: each Bell wave restores one burst seal (two once both are evolved). */
export function templeBell(w: World): void {
  const p = K.bp.temple;
  const cd = w.seal?.cd;
  if (!p || !cd) return;
  let n = p;
  for (let i = 0; i < cd.length && n > 0; i++) {
    if (cd[i]! > 0) {
      cd[i] = 0;
      n--;
    }
  }
}

/** Charged Swarm: a firefly hit sparks a bolt to one more enemy (two once both are evolved). */
export function chargedSpark(w: World, e: Enemy): void {
  const p = K.bp.charged;
  if (!p) return;
  const s = weaponNow(w, "storm", K.st);
  const n = nearest(w, e.x, e.y, s.area, [e.id]);
  if (n) bolt(w, e.x, e.y, n, p - 1, s.area, s.dmg * 0.5, false, false, [e.id]);
}
