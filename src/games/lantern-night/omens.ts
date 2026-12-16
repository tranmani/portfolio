import type { Rand } from "../core/rng";
import { dmgScale, hpScale, waveMix, type Stats } from "./content";
import { near } from "./grid";
import { TOUGH_GEN, toughHp } from "./enemies";
import { eliteAt, spawn } from "./spawn";
import { nightMix } from "./nights";
import { COURT, onGround, shapeOf } from "./shape";
import { drought, edictMods } from "./weekly";
import type { Enemy, World } from "./world";

/**
 * Omens: the parts of the night that make one run differ from the next.
 * Lantern shrines grant a short blessing, elites carry a mark that changes
 * how they fight, and three more night events join the rotation (a treasure
 * moth, ember rain and an elite pack). All of it is off for worlds of the
 * first generation, so old saves and old daily runs play exactly as before.
 */

export type Affix = "swift" | "warded" | "brood" | "leech";
export type Boon = "fury" | "haste" | "ward" | "harvest";

export const AFFIXES: Record<Affix, { name: string; text: string; color: string }> = {
  swift: { name: "Swift", text: "Moves 60% faster.", color: "#8fe3ff" },
  warded: { name: "Warded", text: "Takes 45% less damage.", color: "#c9d4ff" },
  brood: { name: "Brood", text: "Bursts into five Wisps when it dies.", color: "#b48cff" },
  leech: { name: "Leech", text: "Heals 20% of its HP each time it hits you.", color: "#ff6b81" },
};
const AFFIX_IDS = Object.keys(AFFIXES) as Affix[];

export const BOONS: Record<Boon, { name: string; text: string; color: string }> = {
  fury: { name: "Fury", text: "+50% DMG", color: "#ff7a45" },
  haste: { name: "Quickening", text: "-30% Cooldown", color: "#8fe3ff" },
  ward: { name: "Ward", text: "+6 Armor, +3 HP/s", color: "#9be07a" },
  harvest: { name: "Harvest", text: "2x XP, 3x Pickup Range", color: "#ffd36b" },
};
/** A blessing's effect as it plays in this run: under Drought no HP/s, so that part is left out. */
export function boonText(w: Pick<World, "edicts">, id: Boon): string {
  const t = BOONS[id].text;
  return drought(w) ? t.replace(/,? ?\+[\d.]+ HP\/s/, "") : t;
}

const BOON_IDS = Object.keys(BOONS) as Boon[];

export interface Shrine {
  x: number;
  y: number;
  /** 0..1; the shrine lights at 1. */
  charge: number;
  /** Seconds before it gutters out unlit. */
  life: number;
}

/** An ember falling from the sky: a warning circle, then a blast that hurts everyone inside. */
export interface Fall {
  x: number;
  y: number;
  r: number;
  /** Seconds until it lands. */
  t: number;
  /** DMG to shadows, and to the keeper. */
  dmg: number;
  hurt: number;
}

export interface OmenState {
  shrines: Shrine[];
  falls: Fall[];
  boon: Boon | null;
  boonT: number;
  nextShrine: number;
  /** Seconds of ember rain left. */
  rain: number;
  rainAcc: number;
  rainN: number;
  /** Shrines lit and treasure moths caught this run. */
  lit: number;
  /** The last blessing granted, kept after it runs out so the next shrine gives another. */
  last?: Boon | null;
  moths: number;
}

export const SHRINE_R = 36;
/** How far inside the arena ring the keeper is held. */
const ARENA_PAD = 12;
export const SHRINE_LIFE = 35;
/** Seconds of standing in the circle to light a shrine. */
export const SHRINE_CHARGE = 2.5;
export const SHRINE_EVERY = 100;
export const BOON_TIME = 25;
export const RAIN_TIME = 14;
export const MOTH_TIME = 20;
export const FALL_R = 36;

export function newOmens(start: number): OmenState {
  return { shrines: [], falls: [], boon: null, boonT: 0, nextShrine: start + 75, rain: 0, rainAcc: 0, rainN: 0, lit: 0, moths: 0, last: null };
}

let R: Rand;

/** Hands this module the night's random numbers; the simulation calls it once at load. */
export function useOmenRand(r: Rand): void {
  R = r;
}

/** Worlds made before omens existed carry no generation and play without them. */
export function fresh(w: World): boolean {
  return (w.gen ?? 1) >= 2 && !!w.om;
}

/** Gives a new elite its mark. */
export function rollAffix(w: World, e: Enemy): void {
  if (!fresh(w)) return;
  // Leech heals on contact, so a spitter, which hurts from range, never gets it.
  const ids = e.k === "spitter" ? AFFIX_IDS.filter((x) => x !== "leech") : AFFIX_IDS;
  const a = ids[Math.floor(R.next() * ids.length)]!;
  e.ax = a;
  if (a === "swift") e.spd *= 1.6;
  e.xp = Math.round(e.xp * 1.5);
}

/** The blessing's effect on the keeper's numbers. */
export function applyBoon(w: World, st: Stats): Stats {
  const b = w.om?.boon;
  if (!b || !fresh(w)) return st;
  if (b === "fury") st.might *= 1.5;
  else if (b === "haste") st.haste *= 0.7;
  else if (b === "ward") {
    st.armor += 6;
    st.regen += 3;
  } else st.magnet *= 3;
  return st;
}

/** XP multiplier from the Harvest blessing. */
export function xpBoost(w: World): number {
  return fresh(w) && w.om.boon === "harvest" ? 2 : 1;
}

/** What the simulation lends this module, so it never reaches into the step's own state. */
export interface OmenHooks {
  hurt(w: World, amount: number): void;
  hit(w: World, e: Enemy, dmg: number, x: number, y: number): void;
  gem(w: World, x: number, y: number, v: number): void;
}

export function omenTick(w: World, dt: number, h: OmenHooks): void {
  if (!fresh(w)) return;
  const o = w.om;
  if (o.boonT > 0) {
    o.boonT -= dt;
    if (o.boonT <= 0) {
      o.boonT = 0;
      o.boon = null;
    }
  }

  // A boss duel holds the next shrine back, as it does elites and night events:
  // one placed then could land outside the arena wall, out of reach.
  if (w.gen >= 3 && w.arena) o.nextShrine += dt;
  // One shrine at a time, close enough to see, far enough to be a choice.
  if (w.t >= o.nextShrine) {
    o.nextShrine += SHRINE_EVERY;
    if (!o.shrines.length) {
      const a = R.next() * Math.PI * 2;
      const d = 170 + R.next() * 50;
      // On a shaped map the shrine stands on the ground: on the deck, inside the walls, off the pillars.
      const [x, y] = onGround(w, w.x + Math.cos(a) * d, w.y + Math.sin(a) * d, SHRINE_R * 0.6);
      o.shrines.push({ x, y, charge: 0, life: SHRINE_LIFE });
      w.ev.push({ t: "shrine" });
    }
  }
  // A shrine the arena wall shuts out waits, life and charge kept, until the wall falls.
  // The keeper stays ARENA_PAD inside the ring (bosses.ts stepArena).
  const ar = w.gen >= 3 ? w.arena : undefined;
  for (const s of o.shrines) {
    if (ar && Math.hypot(s.x - ar.x, s.y - ar.y) >= ar.r - ARENA_PAD + SHRINE_R) continue;
    s.life -= dt;
    const inside = (w.x - s.x) ** 2 + (w.y - s.y) ** 2 < SHRINE_R * SHRINE_R;
    s.charge = inside ? s.charge + dt / SHRINE_CHARGE : Math.max(0, s.charge - dt / 5);
    if (s.charge >= 1) {
      s.life = 0;
      light(w);
    }
  }
  if (o.shrines.some((s) => s.life <= 0)) o.shrines = o.shrines.filter((s) => s.life > 0);

  if (o.rain > 0) {
    o.rain -= dt;
    o.rainAcc += dt;
    while (o.rainAcc >= 0.4) {
      o.rainAcc -= 0.4;
      // Every fourth ember aims where the keeper stands, so standing still is never safe.
      const aim = o.rainN++ % 4 === 0;
      const a = R.next() * Math.PI * 2;
      const d = aim ? 0 : 40 + R.next() * 200;
      o.falls.push({ x: w.x + Math.cos(a) * d, y: w.y + Math.sin(a) * d, r: FALL_R, t: 1.1, dmg: 45 * hpScale(w.t), hurt: 12 * dmgScale(w.t) });
    }
  }
  for (const f of o.falls) {
    f.t -= dt;
    if (f.t > 0) continue;
    if ((w.x - f.x) ** 2 + (w.y - f.y) ** 2 < f.r ** 2) h.hurt(w, f.hurt);
    near(w, f.x, f.y, f.r, (e) => h.hit(w, e, f.dmg, f.x, f.y));
    w.rings.push({ k: "boom", x: f.x, y: f.y, r: 4, max: f.r, spd: f.r * 6, dmg: 0, knock: 0, hits: [], life: 1 });
  }
  if (o.falls.some((f) => f.t <= 0)) o.falls = o.falls.filter((f) => f.t > 0);
}

function light(w: World): void {
  const o = w.om;
  // Never the same blessing twice in a row, even after the last one ran out.
  const prev = o.last ?? o.boon;
  const pool = BOON_IDS.filter((b) => b !== prev);
  const b = pool[Math.floor(R.next() * pool.length)]!;
  o.boon = b;
  o.last = b;
  o.boonT = BOON_TIME;
  o.lit++;
  if (b === "harvest") for (const g of w.gems) g.pull = true;
  w.ev.push({ t: "boon", id: b });
}

/** The treasure moth flees the keeper on a weaving line, and slips away when its time is up. */
export function flee(w: World, e: Enemy, dt: number, dx: number, dy: number, d: number): void {
  e.rich = (e.rich ?? 0) - dt;
  // Its own timer and a fixed distance decide the escape, never the size of the screen.
  if (e.rich <= 0 || d > MOTH_ESCAPE) {
    gone(w, e);
    return;
  }
  const weave = Math.sin(w.t * 2.2 + e.id) * 0.7;
  const ux = -dx / d;
  const uy = -dy / d;
  const vx = ux - uy * weave;
  const vy = uy + ux * weave;
  const l = Math.hypot(vx, vy) || 1;
  e.dx = vx / l;
  e.dy = vy / l;
}

/** A treasure moth leaves without dying. */
export function gone(w: World, e: Enemy): void {
  e.hp = 0;
  w.ev.push({ t: "event", text: "The treasure moth got away" });
}

/** On a marked death: the brood bursts, the treasure moth pays out. */
export function omenKill(w: World, e: Enemy, h: OmenHooks): void {
  if (!fresh(w)) return;
  if (e.ax === "brood") {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      spawn(w, "wisp", e.x + Math.cos(a) * 14, e.y + Math.sin(a) * 14);
    }
  }
  if (e.rich !== undefined) {
    w.om.moths++;
    w.gold += 1000;
    for (let i = 0; i < 8; i++) h.gem(w, e.x + (R.next() - 0.5) * 50, e.y + (R.next() - 0.5) * 50, 4);
    const [cx, cy] = onGround(w, e.x, e.y);
    w.items.push({ x: cx, y: cy, k: "chest", big: false });
    w.ev.push({ t: "event", text: "Treasure moth caught! +1000 Score and a chest" });
  }
}

// ---- The three new night events ----

/** How far the moth gets from the keeper before it is gone for good. */
const MOTH_ESCAPE = 900;

/** How far from the keeper the moth appears: close enough that a keeper with only short-range weapons can still run it down. */
const MOTH_FAR = 280;

export function treasureMoth(w: World): void {
  let a = R.next() * Math.PI * 2;
  const shape = shapeOf(w);
  // The moth keeps to the ground the keeper can reach (sim.ts). On the bridge
  // it comes along the deck; in the court, from a side with room inside.
  if (shape === "bridge") a = Math.sin(a) < 0 ? -Math.PI / 2 + Math.cos(a) * 0.5 : Math.PI / 2 - Math.cos(a) * 0.5;
  else if (shape === "court") {
    const room = (b: number) => Math.max(Math.abs(w.x + Math.cos(b) * MOTH_FAR), Math.abs(w.y + Math.sin(b) * MOTH_FAR)) <= COURT - 40;
    for (let q = 0; q < 4 && !room(a); q++) a += Math.PI / 2;
  }
  let x = w.x + Math.cos(a) * MOTH_FAR;
  let y = w.y + Math.sin(a) * MOTH_FAR;
  if (shape !== "open") [x, y] = onGround(w, x, y, 10);
  const e = spawn(w, "wisp", x, y);
  // Its own toughness and pace replace the wisp's, so the Weekly's edicts (Swarm, Bulwark, Restless)
  // and generation 13's tougher shadows apply here too.
  const em = edictMods(w);
  const tough = w.gen >= TOUGH_GEN ? toughHp(w.t) : 1;
  e.max = e.hp = 60 * hpScale(w.t) * em.hp * tough;
  e.r = 10;
  e.spd = 84 * em.speed;
  e.dmg = 0;
  e.xp = 10;
  e.rich = MOTH_TIME;
  w.ev.push({ t: "event", text: "A treasure moth! Catch it before it flies off" });
}

export function emberRain(w: World): void {
  w.om.rain = RAIN_TIME;
  w.om.rainAcc = 0.4;
  w.ev.push({ t: "event", text: "Ember rain! Stay out of the circles" });
}

export function elitePack(w: World): void {
  const kinds = nightMix(w.night, waveMix(w.t)).filter(([k]) => k !== "bat");
  const a = R.next() * Math.PI * 2;
  for (let i = 0; i < 3; i++) rollAffix(w, eliteAt(w, kinds, a + (i - 1) * 0.35));
  w.ev.push({ t: "event", text: "Elite pack: three marked shadows" });
}
