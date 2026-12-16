import { ENEMIES, type EnemyKind } from "./content";
import { arenaAt, onGround } from "./shape";
import { spawn } from "./spawn";
import { hurt } from "./combat";
import { dropGem } from "./pickups";
import { ashLands } from "./hazards";
import { R, bossAlive, fx, type Enemy, type Warn, type World } from "./world";

/**
 * What bosses and ranged shadows do beyond walking at the keeper.
 *
 * Rules generation 3 gives each boss a set of attacks. Every attack is shown
 * before it lands: a red line before a charge or a beam, a red circle where a
 * leap or a falling star comes down. Below half health a boss enrages and adds
 * new attacks. A ring of lantern posts closes around the keeper five seconds
 * before a boss comes, and bursts into XP once the boss is dead. The ring is a
 * wall, not a hazard, and while it stands the crowd thins to a fifth and elites
 * and night events wait (see spawnTick), so the fight is a duel.
 *
 * Generations 1 and 2 keep the old boss (bossAct) so their saves and dailies
 * replay exactly.
 */

export type PatternId = "dash" | "leap" | "ring" | "fan" | "spiral" | "summon" | "beam" | "rain";

export interface PatternDef {
  name: string;
  /** What the warning tells the player, for the bestiary. */
  text: string;
  /** Seconds of warning before it lands. */
  tele: number;
  /** Damage as a share of the boss's contact damage. */
  dmg: number;
}

export const PATTERNS: Record<PatternId, PatternDef> = {
  dash: { name: "Charge", text: "A red line, then a charge along it.", tele: 0.75, dmg: 1 },
  leap: { name: "Leap", text: "A red circle on you, then the boss lands in it.", tele: 1.1, dmg: 1.5 },
  ring: { name: "Orb Ring", text: "The boss glows, then fires orbs all around.", tele: 0.7, dmg: 0.8 },
  fan: { name: "Volley", text: "A short line, then a fan of orbs.", tele: 0.5, dmg: 0.8 },
  spiral: { name: "Spiral", text: "Turning arms of orbs for a few seconds.", tele: 0.45, dmg: 0.7 },
  summon: { name: "Summon", text: "Small circles, then shadows step out of them.", tele: 0.9, dmg: 0 },
  beam: { name: "Beam", text: "A long red line, then a beam of light along it.", tele: 0.9, dmg: 1.2 },
  rain: { name: "Star Fall", text: "Circles around you, then stars fall one by one.", tele: 0.85, dmg: 1 },
};

export interface BossDef {
  title: string;
  /** Attacks from the start, and the ones added at half health. */
  p1: PatternId[];
  p2: PatternId[];
  /** Seconds of walking between attacks. */
  cd: number;
  /** What its summons are. */
  minion: EnemyKind;
}

export const BOSSES: Partial<Record<EnemyKind, BossDef>> = {
  moth: { title: "Mother of the Swarm", p1: ["summon", "dash", "fan"], p2: ["spiral"], cd: 1.6, minion: "wisp" },
  warden: { title: "Keeper of the Old Gate", p1: ["ring", "leap", "fan"], p2: ["beam"], cd: 1.8, minion: "shade" },
  eclipse: { title: "The Night Without Dawn", p1: ["spiral", "beam", "summon"], p2: ["rain", "dash"], cd: 1.4, minion: "shade" },
  ferryman: { title: "Who Rows the Dead", p1: ["beam", "summon", "dash"], p2: ["rain"], cd: 1.6, minion: "wisp" },
  wyrm: { title: "Coils Beneath the Bridge", p1: ["fan", "dash", "ring"], p2: ["spiral", "beam"], cd: 1.4, minion: "wisp" },
  gargoyle: { title: "Stone That Wakes", p1: ["leap", "ring", "fan"], p2: ["rain"], cd: 1.8, minion: "shade" },
  king: { title: "Crowned in Ash", p1: ["spiral", "leap", "summon"], p2: ["beam", "ring"], cd: 1.4, minion: "wraith" },
  cinder: { title: "Ash That Remembers Fire", p1: ["rain", "leap", "fan"], p2: ["ring", "spiral"], cd: 1.4, minion: "shade" },
  bellman: { title: "Rings the Last Hour", p1: ["ring", "dash", "summon"], p2: ["beam", "rain"], cd: 1.5, minion: "bat" },
  umbra: { title: "The Dark Before Dawn", p1: ["beam", "spiral", "summon"], p2: ["rain", "leap", "dash"], cd: 1.2, minion: "wraith" },
};

/** How many times an attack repeats once the boss is enraged. */
const REPEAT: Partial<Record<PatternId, number>> = { dash: 2, leap: 3, ring: 2, beam: 2 };

/** The arena: its radius in world units, posts around it, and seconds of warning before the boss. */
export const ARENA_R = 220;
export const ARENA_POSTS = 18;

/**
 * Where the arena's post i stands, or null when that point of the ring lies
 * beyond the court's walls (a ring raised in a corner): no post there.
 */
export function arenaPost(w: World, i: number): [number, number] | null {
  const a = w.arena!;
  const ang = (i / ARENA_POSTS) * Math.PI * 2;
  const x = a.x + Math.cos(ang) * a.r;
  const y = a.y + Math.sin(ang) * a.r;
  const [gx, gy] = onGround(w, x, y, 6);
  return Math.abs(gx - x) + Math.abs(gy - y) > 1e-6 ? null : [x, y];
}
export const ARENA_LEAD = 5;

const DASH_LEN = 300;
const DASH_TIME = 0.45;
const BEAM_LEN = 560;

export function orb(w: World, e: Enemy, a: number, speed: number, f = 0.8): void {
  w.shots.push({ k: "orb", x: e.x, y: e.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, dmg: e.dmg * f, life: 4, pierce: 0, r: 6, tgt: -1, back: false, hits: [] });
}

/** The boss of generations 1 and 2. */
export function bossAct(w: World, e: Enemy, dt: number, d: number, dx: number, dy: number): void {
  e.t -= dt;
  e.t2 -= dt;
  if (e.t <= 0) {
    if (e.k === "moth") {
      e.t = 5;
      for (let i = 0; i < 7; i++) spawn(w, "wisp", e.x + Math.cos(i) * 40, e.y + Math.sin(i) * 40);
    } else {
      e.t = e.k === "warden" ? 3.4 : 2.8;
      const n = e.k === "warden" ? 12 : 16;
      const off = R.next();
      for (let i = 0; i < n; i++) orb(w, e, ((i + off) / n) * Math.PI * 2, 110);
      if (e.k === "eclipse" && R.chance(0.5)) for (let i = 0; i < 8; i++) spawn(w, "shade", e.x + Math.cos(i) * 60, e.y + Math.sin(i) * 60);
    }
  }
  if (e.t2 <= 0 && d < 380) {
    e.t2 = e.k === "moth" ? 6.5 : 8;
    e.kx = (dx / d) * 330;
    e.ky = (dy / d) * 330;
  }
}

/** True while a boss is in the air: it passes over the keeper without touching. */
export function airborne(e: Enemy): boolean {
  return !!e.atk && e.atk.p === "leap" && e.atk.s === 0;
}

/** A leaping boss does no contact damage, in the air or as it lands: its landing circle is the hit. */
export function noTouch(e: Enemy): boolean {
  return !!e.atk && e.atk.p === "leap";
}

function warn(w: World, e: Enemy, k: Warn["k"], x: number, y: number, a: number, len: number, r: number, t: number, dmg: number, live = 0): Warn {
  const it: Warn = { k, x, y, a, len, r, t, max: t, dmg, live, src: e.id };
  (w.warns ??= []).push(it);
  return it;
}

/** A point pulled inside the arena, if there is one. */
export function inArena(w: World, x: number, y: number, pad: number): [number, number] {
  const a = w.arena;
  if (!a) return [x, y];
  const dx = x - a.x;
  const dy = y - a.y;
  const d = Math.hypot(dx, dy);
  const m = a.r - pad;
  return d > m ? [a.x + (dx / d) * m, a.y + (dy / d) * m] : [x, y];
}

/** True when a body of radius r can stand at (x, y): inside the ring and on open ground. */
function standable(w: World, x: number, y: number, r: number): boolean {
  const [ax, ay] = inArena(w, x, y, r);
  if (Math.abs(ax - x) > 1e-6 || Math.abs(ay - y) > 1e-6) return false;
  const [gx, gy] = onGround(w, x, y, r);
  return Math.abs(gx - x) < 1e-6 && Math.abs(gy - y) < 1e-6;
}

/**
 * Where a leaping boss comes down: the keeper's spot, moved into the ring.
 * When that spot is stone (a pillar the ring cuts through, which a big boss
 * cannot stand as near as the keeper can), the nearest point that is both in
 * the ring and on open ground, found ring by ring outward.
 */
function landing(w: World, e: Enemy): [number, number] {
  const [x, y] = inArena(w, w.x, w.y, e.r);
  if (standable(w, x, y, e.r)) return [x, y];
  const reach = 2 * (w.arena?.r ?? 240);
  for (let d = 6; d <= reach; d += 6) {
    const n = Math.max(12, Math.ceil(d / 6));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const px = x + Math.cos(a) * d;
      const py = y + Math.sin(a) * d;
      if (standable(w, px, py, e.r)) return [px, py];
    }
  }
  return [e.x, e.y];
}

/** A generation-3 boss: walk, pick an attack, warn, strike. Returns its walking velocity. */
export function bossMove(w: World, e: Enemy, dt: number, d: number, dx: number, dy: number): [number, number] {
  const def = BOSSES[e.k];
  if (!def) return [(dx / d) * e.spd, (dy / d) * e.spd];
  const mad = e.ph === 2;
  if (!mad && e.hp < e.max * 0.5) enrage(w, e);
  const fast = mad ? 1.15 : 1;
  if (!e.atk) {
    e.t -= dt;
    if (e.t > 0) return [(dx / d) * e.spd * fast, (dy / d) * e.spd * fast];
    begin(w, e, def, Math.atan2(dy, dx));
  }
  return act(w, e, def, dt, d, dx, dy);
}

/** A boss turns to its second set of attacks: at half health, or halfway through a Long Shadow. */
export function enrage(w: World, e: Enemy): void {
  e.ph = 2;
  w.ev.push({ t: "enrage", k: e.k });
  fx(w, e.x, e.y, 30, "#ff6b6b", 220, 4);
  if (!e.atk) e.t = Math.min(e.t, 0.6);
}

function pick(e: Enemy, def: BossDef): PatternId {
  const pool = e.ph === 2 ? [...def.p1, ...def.p2] : def.p1;
  let i = Math.floor(R.next() * pool.length);
  // Never the same attack twice in a row.
  if (pool[i] === e.lp && pool.length > 1) i = (i + 1 + Math.floor(R.next() * (pool.length - 1))) % pool.length;
  return pool[i]!;
}

/** Warning time. Enraged bosses warn a little faster, except for a Leap: its circle starts on the keeper, so a keeper at base speed needs the full time to walk out. */
function tele(e: Enemy, p: PatternId): number {
  return PATTERNS[p].tele * (e.ph === 2 && p !== "leap" ? 0.85 : 1);
}

function begin(w: World, e: Enemy, def: BossDef, aim: number): void {
  const p = pick(e, def);
  e.lp = p;
  const n = e.ph === 2 ? (REPEAT[p] ?? 1) : 1;
  e.atk = { p, s: 0, t: 0, m: 0, n, a: aim, x: w.x, y: w.y, c: 0 };
  windUp(w, e, def, aim);
}

/** Starts the warning stage of the current attack, aimed at the keeper. */
function windUp(w: World, e: Enemy, def: BossDef, aim: number): void {
  const at = e.atk!;
  const p = at.p;
  const T = tele(e, p);
  const mad = e.ph === 2;
  at.s = 0;
  at.t = at.m = T;
  at.a = aim;
  at.c = 0;
  // The lane covers all the charge can touch: its full run, plus the boss's radius and the keeper's.
  if (p === "dash") warn(w, e, "line", e.x, e.y, aim, DASH_LEN + e.r + 10, e.r + 10, T, 0);
  else if (p === "leap") {
    // Where the boss can really stand: in the ring and, on the court, clear of
    // the stone. The keeper can stand closer to a pillar than a big boss can,
    // so the circle, the landing and the slam all use this one settled point.
    const [x, y] = landing(w, e);
    at.x = x;
    at.y = y;
    warn(w, e, "circle", x, y, 0, 0, 72, T, e.dmg * PATTERNS.leap.dmg);
  } else if (p === "ring" || p === "spiral") warn(w, e, "circle", e.x, e.y, 0, 0, e.r + 26, T, 0);
  else if (p === "fan") warn(w, e, "line", e.x, e.y, aim, 200, 6, T, 0);
  else if (p === "beam") warn(w, e, "line", e.x, e.y, aim, BEAM_LEN, 13, T, e.dmg * PATTERNS.beam.dmg, 0.5);
  else if (p === "summon") {
    const n = (e.k === "moth" ? 6 : 5) + (mad ? 3 : 0);
    const off = R.next() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * Math.PI * 2;
      const r = 110 + R.next() * 40;
      const [x, y] = inArena(w, w.x + Math.cos(a) * r, w.y + Math.sin(a) * r, 20);
      warn(w, e, "circle", x, y, 0, 0, 22, T, 0).sp = def.minion;
    }
  } else if (p === "rain") {
    const n = mad ? 9 : 7;
    for (let i = 0; i < n; i++) {
      const a = R.next() * Math.PI * 2;
      const r = i === 0 ? 0 : 50 + R.next() * 110;
      const [x, y] = inArena(w, w.x + Math.cos(a) * r, w.y + Math.sin(a) * r, 30);
      warn(w, e, "circle", x, y, 0, 0, 46, T + i * 0.16, e.dmg * PATTERNS.rain.dmg);
    }
    // The boss keeps walking while the stars fall; the attack ends after the last.
    at.t = at.m = T + n * 0.16 + 0.2;
  }
}

/** One step of the current attack. Returns the boss's velocity. */
function act(w: World, e: Enemy, def: BossDef, dt: number, d: number, dx: number, dy: number): [number, number] {
  const at = e.atk!;
  const p = at.p;
  const mad = e.ph === 2;
  at.t -= dt;
  if (at.s === 0) {
    // Warning stage. Most bosses plant their feet so the warning stays true.
    if (p === "rain") {
      if (at.t <= 0) return finish(e, def);
      return [(dx / d) * e.spd * 0.5, (dy / d) * e.spd * 0.5];
    }
    if (at.t > 0) {
      if (p !== "leap") return [0, 0];
      // In the air: arrive at the circle just as the warning runs out.
      const left = Math.max(at.t, dt);
      return [(at.x - e.x) / left, (at.y - e.y) / left];
    }
    // The warning is over: strike.
    at.s = 1;
    if (p === "dash") {
      at.t = at.m = DASH_TIME;
      fx(w, e.x, e.y, 10, "#ff9b9b", 120);
    } else if (p === "leap") {
      at.t = at.m = 0.3;
      e.x = at.x;
      e.y = at.y;
      fx(w, e.x, e.y, 22, "#ffb36b", 200, 4);
      w.ev.push({ t: "slam", big: true });
      if (mad) for (let i = 0; i < 8; i++) orb(w, e, (i / 8) * Math.PI * 2 + at.n * 0.4, 120, PATTERNS.leap.dmg * 0.5);
    } else if (p === "ring") {
      at.t = at.m = 0.35;
      const n = (e.k === "warden" ? 14 : 12) + (mad ? 4 : 0);
      const off = R.next();
      for (let i = 0; i < n; i++) orb(w, e, ((i + off) / n) * Math.PI * 2, 115, PATTERNS.ring.dmg);
    } else if (p === "fan") {
      at.t = at.m = 0.3;
      const n = mad ? 7 : 5;
      for (let i = 0; i < n; i++) orb(w, e, at.a + (i - (n - 1) / 2) * 0.22, 160, PATTERNS.fan.dmg);
    } else if (p === "spiral") {
      at.t = at.m = 2.4;
      at.x = R.chance(0.5) ? 1 : -1;
    } else if (p === "summon") at.t = at.m = 0.3;
    else if (p === "beam") at.t = at.m = 0.55;
  }
  // Strike stage.
  if (p === "dash") {
    // at.c is the distance run so far: the charge stops at DASH_LEN, whatever the step size.
    const left = DASH_LEN - at.c;
    if (at.t <= 0 || left <= 1e-6) return next(w, e, def, dt, d, dx, dy);
    const v = Math.min(DASH_LEN / DASH_TIME, left / dt);
    at.c += v * dt;
    return [Math.cos(at.a) * v, Math.sin(at.a) * v];
  }
  if (p === "spiral") {
    const arms = mad ? 3 : 2;
    at.a += 2.1 * at.x * dt;
    at.c -= dt;
    if (at.c <= 0) {
      at.c += 0.13;
      for (let i = 0; i < arms; i++) orb(w, e, at.a + (i / arms) * Math.PI * 2, 115, PATTERNS.spiral.dmg);
    }
    if (at.t <= 0) return finish(e, def);
    return [(dx / d) * e.spd * 0.35, (dy / d) * e.spd * 0.35];
  }
  if (at.t <= 0) return next(w, e, def, dt, d, dx, dy);
  return [0, 0];
}

/** Repeats an enraged attack, or ends it. */
function next(w: World, e: Enemy, def: BossDef, dt: number, d: number, dx: number, dy: number): [number, number] {
  const at = e.atk!;
  at.n--;
  if (at.n > 0) {
    windUp(w, e, def, Math.atan2(dy, dx));
    // A repeat is quicker: the player has just seen it. A Leap is not (see tele).
    if (at.p !== "leap") {
      at.t = at.m = at.t * 0.75;
      for (const x of w.warns ?? []) if (x.src === e.id && x.t > at.t) x.t = x.max = at.t;
    }
    // Its first warning step runs now, as stepWarns counts its warnings down later this step,
    // so the attack and its warnings keep one deadline (a first attack does the same via begin).
    return act(w, e, def, dt, d, dx, dy);
  }
  return finish(e, def);
}

function finish(e: Enemy, def: BossDef): [number, number] {
  e.atk = undefined;
  e.t = def.cd * (e.ph === 2 ? 0.75 : 1);
  return [0, 0];
}

/** Keeps a boss inside the arena. A charge that meets the wall stops there. */
export function keepIn(w: World, e: Enemy): void {
  const a = w.arena;
  if (!a) return;
  const dx = e.x - a.x;
  const dy = e.y - a.y;
  const d = Math.hypot(dx, dy);
  const m = a.r - e.r * 0.6;
  if (d <= m) return;
  e.x = a.x + (dx / d) * m;
  e.y = a.y + (dy / d) * m;
  if (e.atk?.p === "dash" && e.atk.s === 1) e.atk.t = Math.min(e.atk.t, 0);
}

/** Point-in-warning test, with the keeper's own size. */
function inside(wn: Warn, x: number, y: number): boolean {
  if (wn.k === "circle") return (x - wn.x) ** 2 + (y - wn.y) ** 2 < (wn.r + 8) ** 2;
  const ux = Math.cos(wn.a);
  const uy = Math.sin(wn.a);
  const px = x - wn.x;
  const py = y - wn.y;
  const along = px * ux + py * uy;
  return along > -8 && along < wn.len + 8 && Math.abs(px * uy - py * ux) < wn.r + 8;
}

/** Counts every warning down. One that runs out hurts the keeper if they stand in it, or lets out its shadow. */
export function stepWarns(w: World, dt: number): void {
  const list = w.warns;
  if (!list?.length) return;
  for (const wn of list) {
    // A hit can kill the boss (a revive burst, say) and bossGone then drops its warnings: skip those.
    if (w.warns !== list && !w.warns?.includes(wn)) continue;
    const was = wn.t;
    wn.t -= dt;
    if (wn.t > 0) continue;
    if (was > 0) {
      // It lands now.
      if (wn.sp) {
        const s = spawn(w, wn.sp, wn.x, wn.y);
        s.t = 0.5;
        // A called bat dives straight at the keeper, as a bat swarm does.
        if (s.k === "bat") {
          const a = Math.atan2(w.y - s.y, w.x - s.x);
          s.dx = Math.cos(a);
          s.dy = Math.sin(a);
        }
        fx(w, wn.x, wn.y, 6, "#c9a6ff", 80);
      } else if (wn.burn) {
        ashLands(w, wn);
      } else if (wn.k === "circle" && wn.dmg > 0 && !wn.live) {
        fx(w, wn.x, wn.y, 10, "#ffb36b", 150);
        if (wn.r < 60) w.ev.push({ t: "slam", big: false });
      }
    }
    if (wn.dmg > 0 && (was > 0 || wn.t > -wn.live) && inside(wn, w.x, w.y)) hurt(w, wn.dmg, null);
  }
  // Expire from the current list, which bossGone may have replaced during the loop.
  const now = w.warns;
  if (now?.some((wn) => wn.t <= -wn.live)) w.warns = now.filter((wn) => wn.t > -wn.live);
}

/** Removes what a dead boss left behind: its warnings, and every orb in the air. */
export function bossGone(w: World, e: Enemy): void {
  if (w.warns) w.warns = w.warns.filter((wn) => wn.src !== e.id);
  for (const s of w.shots) {
    if (s.k !== "orb") continue;
    fx(w, s.x, s.y, 1, "#f0c0ff", 40, 2);
    // Disarmed in place too: a boss can die inside stepShots, which is still walking the old list.
    s.life = 0;
    s.dmg = 0;
  }
  w.shots = w.shots.filter((s) => s.k !== "orb");
}

/**
 * The arena, once per step after the keeper moves: raised five seconds before a
 * boss, the keeper held inside by the ring, and the posts burst into XP once
 * the boss is dead.
 */
export function stepArena(w: World, dt: number, next: EnemyKind | null): void {
  const a = w.arena;
  if (!a) {
    if (next && w.t >= w.nextBoss - ARENA_LEAD && !bossAlive(w)) {
      // On the bridge or in the court the ring moves just enough to stand wholly on the ground.
      const [x, y] = arenaAt(w, ARENA_R);
      w.arena = { x, y, r: ARENA_R, t: 0, b: 0 };
      w.ev.push({ t: "arena", up: true, k: next });
    }
    return;
  }
  a.t += dt;
  if (a.b && !bossAlive(w)) {
    const v = 4 + 4 * w.bosses;
    for (let i = 0; i < ARENA_POSTS; i++) {
      const at = arenaPost(w, i);
      if (!at) continue;
      const [x, y] = at;
      dropGem(w, x, y, v, true);
      fx(w, x, y, 5, "#ffd36b", 120);
    }
    w.arena = undefined;
    w.ev.push({ t: "arena", up: false });
    return;
  }
  const dx = w.x - a.x;
  const dy = w.y - a.y;
  const d = Math.hypot(dx, dy);
  if (!ringHold(w)) return;
  // A spark where the keeper leans on the ring, four times a second.
  if (Math.floor(a.t * 4) !== Math.floor((a.t - dt) * 4)) {
    fx(w, a.x + (dx / d) * (a.r - 4), a.y + (dy / d) * (a.r - 4), 3, "#ffd36b", 60);
  }
}

/**
 * The ring is a wall: the keeper slides along it. It never hurts, so kiting
 * along the edge is safe; the danger is being cornered there. Returns true
 * when it pulled the keeper back in.
 */
export function ringHold(w: World): boolean {
  const a = w.arena;
  if (!a) return false;
  const dx = w.x - a.x;
  const dy = w.y - a.y;
  const d = Math.hypot(dx, dy);
  const m = a.r - 12;
  if (d <= m) return false;
  w.x = a.x + (dx / d) * m;
  w.y = a.y + (dy / d) * m;
  return true;
}

/** Boss names for the bestiary and the intro card. */
export function bossTitle(k: EnemyKind): string {
  return BOSSES[k]?.title ?? ENEMIES[k].name;
}
