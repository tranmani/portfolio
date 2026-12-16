import { Rand } from "../core/rng";
import { ARSENAL_GEN, BOSS_EVERY, WEAPONS, lv, stats, weaponFinal, type EnemyKind, type KeeperId, type Levels, type Stats, type WeaponId, type WStat } from "./content";
import { edictMods, edictStats, type Edict } from "./weekly";
import { bondPower, type BondId } from "./bonds";
import { STAR_DMG, inStar } from "./constellations";
import { useRand } from "./spawn";
import { applyBoon, newOmens, useOmenRand, type Affix, type Boon, type OmenState } from "./omens";
import type { PatternId } from "./bosses";
import { newSkill, skillStats, type SkillId, type SkillState } from "./skill-data";
import type { Formation } from "./formations";
import type { PalState } from "./companions";
import { forkBanish, forkPicks, forkRerolls } from "./workshop";
import { INK, SUNPIN, THIMBLE, starRerolls, tv } from "./trinkets";

/**
 * The night's data: the keeper, the shadows, every weapon and pickup. A World
 * is plain data, so a run can be saved as JSON and picked up again. Only the
 * short-lived things (shots, rings, sparks of light) are dropped from a save;
 * they are back within a second anyway.
 *
 * This module also holds the step's shared state: the run's random numbers
 * and the stats and bond powers worked out once at the start of each step.
 */

export type RunMode = "dusk" | "daily" | "weekly" | "endless" | "shadow";

/** Endless opens two minutes into the night, with a head start of three upgrades. */
export const ENDLESS_START = 120;

export interface Enemy {
  id: number;
  k: EnemyKind;
  x: number;
  y: number;
  kx: number;
  ky: number;
  hp: number;
  max: number;
  r: number;
  spd: number;
  dmg: number;
  xp: number;
  elite: boolean;
  boss: boolean;
  /** Ability timers. */
  t: number;
  t2: number;
  /** Bats fly straight; this is their heading. */
  dx: number;
  dy: number;
  flash: number;
  thorn: number;
  /** Seconds of Burn left, and its DMG per second. */
  burn: number;
  bd?: number;
  /** Seconds to the next Burn tick, kept apart from the duration so a refresh never delays damage. */
  bt?: number;
  /** Seconds of Briar Mark left. */
  mark?: number;
  /** An elite's omen mark, and the seconds a treasure moth has left before it flies off. */
  ax?: Affix;
  rich?: number;
  /** Generation 3 bosses: the attack under way, 2 once enraged, and the last attack used. */
  atk?: Attack;
  ph?: number;
  lp?: PatternId;
  /** Generation 5: seconds an Overgrowth root still holds it. */
  root?: number;
  /** Generation 6: the formation it marches in, until it breaks off. */
  fm?: Formation;
  /** Generation 7: seconds a Moon Pool still slows it. */
  slow?: number;
}

/**
 * A boss attack in progress. s is the stage (0 warning, 1 striking), t the
 * seconds left in it and m its length; n counts repeats left. a is the aim,
 * x and y a target (or, for the spiral, its turn direction), c a fire timer.
 */
export interface Attack {
  p: PatternId;
  s: number;
  t: number;
  m: number;
  n: number;
  a: number;
  x: number;
  y: number;
  c: number;
}

/**
 * A warning on the ground before a boss attack lands: a line (from x, y along
 * angle a, len long and r wide on each side) or a circle (radius r). It lands
 * when t reaches 0 and hurts for dmg if the keeper is inside; a beam stays live
 * for live more seconds. sp, when set, is the shadow that steps out of it.
 */
export interface Warn {
  k: "line" | "circle";
  x: number;
  y: number;
  a: number;
  len: number;
  r: number;
  t: number;
  max: number;
  dmg: number;
  live: number;
  /** The boss that made it, or -1 for a Night's own hazard (hazards.ts). */
  src: number;
  sp?: EnemyKind;
  /** Falling ash (Night 4): it also burns the shadows standing in it, bosses aside. */
  burn?: boolean;
}

/** The ring of lantern posts around a boss fight. t is its age; b is 1 once the boss has come. */
export interface Arena {
  x: number;
  y: number;
  r: number;
  t: number;
  b: number;
}

export interface Gem {
  x: number;
  y: number;
  v: number;
  pull: boolean;
}

export interface Item {
  x: number;
  y: number;
  k: "heart" | "chest" | "magnet" | "bomb" | "coin";
  big: boolean;
  /** Generation 7 coins: how many, and whether the keeper's pull has caught them. */
  v?: number;
  pull?: boolean;
  /** A chest a boss dropped: from generation 8 its relic choice comes when it is opened. */
  boss?: boolean;
}

/** Generation 7: a paper lantern or shrine urn at the edge of the light, broken for what it holds. */
export interface Prop {
  x: number;
  y: number;
  k: "lantern" | "urn";
}

/**
 * Generation 7: a Moonbeam. It rises from the keeper (or from x, y when set),
 * along angle a, len long and wd wide on each side.
 */
export interface Beam {
  a: number;
  len: number;
  wd: number;
  dmg: number;
  life: number;
  tick: number;
  /** Generation 13: seconds between ticks; BEAM_TICK when absent. */
  every?: number;
  x?: number;
  y?: number;
}

/** Generation 7: a lightning bolt's path, x and y pairs, drawn for a moment. */
export interface Zap {
  p: number[];
  life: number;
}

export interface Shot {
  k: "arrow" | "fly" | "kite" | "orb";
  /** Shot by a Lantern skill: kept through a save, like the skill's waves. */
  skill?: true;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  life: number;
  pierce: number;
  r: number;
  tgt: number;
  back: boolean;
  /** Seconds a boomerang has spent flying home. */
  ret?: number;
  /** Seconds to the next Fire Kite patch. */
  tr?: number;
  hits: number[];
}

export interface Ring {
  k: "bell" | "flare" | "boom" | "wind" | "skill";
  x: number;
  y: number;
  r: number;
  max: number;
  spd: number;
  dmg: number;
  knock: number;
  hits: number[];
  life: number;
  /** A Lantern skill ring's colour. */
  c?: string;
}

export interface Patch {
  x: number;
  y: number;
  r: number;
  dmg: number;
  life: number;
  tick: number;
  /** Fire Kite trail: it has its own budget so it never evicts Ember Trail patches. */
  kt?: boolean;
  /** Generation 7 Moon Pool: it slows what stands in it, and has a budget of its own. */
  pl?: boolean;
}

export interface Strike {
  x: number;
  y: number;
  r: number;
  dmg: number;
  t: number;
}

export interface Fx {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}

export type Ev =
  | { t: "level" }
  | { t: "hurt" }
  | { t: "kill"; boss: boolean }
  | { t: "boss"; k: EnemyKind }
  | { t: "bossdown"; k: EnemyKind }
  | { t: "dawn" }
  | { t: "dead" }
  | { t: "timeup" }
  | { t: "wind" }
  | { t: "heart" }
  | { t: "guard" }
  | { t: "chest"; text: string; big: boolean; prizes: Prize[] }
  | { t: "awake"; id: WeaponId }
  | { t: "elite" }
  | { t: "bond"; id: BondId }
  | { t: "relic" }
  | { t: "shrine" }
  | { t: "boon"; id: Boon }
  | { t: "event"; text: string }
  | { t: "enrage"; k: EnemyKind }
  | { t: "slam"; big: boolean }
  | { t: "ash" }
  | { t: "toll" }
  | { t: "arena"; up: boolean; k?: EnemyKind }
  | { t: "bomb" }
  | { t: "skill"; id: SkillId }
  | { t: "skillReady" }
  | { t: "prop"; k: Prop["k"] }
  | { t: "coin"; v: number };

/** One thing a chest gave, in the order the reveal shows it. */
export type Prize =
  | { k: "weapon" | "charm"; id: string; level: number }
  | { k: "awake"; id: WeaponId }
  | { k: "gold"; v: number }
  | { k: "heal" };

export interface World {
  mode: RunMode;
  /**
   * Rules generation: 2 adds the omens, 3 the boss attacks, arena and Flash Powder, 4 bigger chests
   * and banishing, 5 the Lantern skills, 6 the Nights and formations. Saves and dailies keep the
   * rules they began with.
   */
  gen: number;
  /** The Weekly's edicts (weekly.ts), kept with the run so it ends by the rules it was dealt. */
  edicts?: Edict[];
  /** The companion moth's flight (companions.ts), in a run that took one. */
  pal?: PalState;
  /** Achievements earned during this run, for its results screen (a toast can be covered by the next panel). */
  feats?: string[];
  /** Generation 8: the fused bond (constellations.ts), and the pairs a boss chest is offering to fuse. */
  star?: string;
  starOffer?: string[];
  /** Generation 6: the Night (nights.ts). Absent on Night 1, the meadow, as in every older save. */
  night?: number;
  /** Nights 4 and 5 (hazards.ts): when the next ash falls or the bell next tolls, and the seconds left of a toll. */
  hzAt?: number;
  toll?: number;
  /** Night 6 (hazards.ts): the share of the light the night has taken, and the bosses felled so far, whose kills give it back. */
  fade?: number;
  fadeN?: number;
  om: OmenState;
  keeper: KeeperId;
  moon: number;
  rs: number;
  /**
   * Generation 5 on: the particles' own random stream. A save drops the particles, so if they
   * drew from rs, a reload would shift every later roll of the night.
   */
  vs?: number;
  /** Seconds of night played. */
  t: number;
  kills: number;
  bosses: number;
  chests: number;
  gold: number;
  level: number;
  xp: number;
  pending: number;
  rerolls: number;
  /** Workshop ranks this night started with. Empty in the daily, so every player starts equal. */
  shop: Levels;
  x: number;
  y: number;
  hp: number;
  inv: number;
  fx0: number;
  fy0: number;
  weapons: Levels;
  charms: Levels;
  awake: string[];
  /** Limit-break ranks of evolved weapons. */
  limit: Levels;
  /** Boss relics owned, and the choice of three waiting after a boss (empty when none). */
  relics: string[];
  relicOffer: string[];
  /** Relic choices still owed, when two bosses fall before the player picks. */
  relicDue: number;
  /** Clock value the run started at: the Endless head start. */
  t0: number;
  /** Bonds awake now, so a newly woken one can be announced. */
  bonds: BondId[];
  /** Seconds left of a Resonance surge. */
  reso: number;
  lampUsed: boolean;
  /** The Candle Stub trinket has saved the keeper this run. */
  stubUsed?: boolean;
  cds: Partial<Record<string, number>>;
  enemies: Enemy[];
  gems: Gem[];
  items: Item[];
  shots: Shot[];
  rings: Ring[];
  patches: Patch[];
  strikes: Strike[];
  fx: Fx[];
  nextId: number;
  spawnAcc: number;
  nextElite: number;
  nextBoss: number;
  bossCount: number;
  nextEvent: number;
  eventN: number;
  thornA: number;
  /** True once the Eclipse has fallen. */
  dawn: boolean;
  dead: boolean;
  windUsed: boolean;
  hurtAt: number;
  /** When the first hit landed, or -1. */
  firstHurt: number;
  codex: Partial<Record<string, number>>;
  /** Half the view's diagonal in world units, set by the screen. */
  viewR: number;
  /** Half the view's width and height in world units (a fixed box in the Daily). Absent in tests and old saves. */
  view?: { hw: number; hh: number };
  ev: Ev[];
  /** Generation 3: boss warnings on the ground, and the arena while one stands. Absent before. */
  warns?: Warn[];
  arena?: Arena;
  /** Generation 4: banishes left this run, and the upgrades banished from the level-up pool. Absent before. */
  banish?: number;
  banned?: string[];
  /** Generation 5: the keeper's Lantern skill. Absent before. */
  sk?: SkillState;
  /**
   * Generation 7: props at the edge of the light and when the next one comes, ember coins
   * picked up this run (meta gold, apart from the score), and the second arsenal's state:
   * Moonbeams, bolt paths, and the Paper Seals' turn and each seal's seconds until it is back.
   */
  props?: Prop[];
  nextProp?: number;
  coins?: number;
  beams?: Beam[];
  zaps?: Zap[];
  seal?: { a: number; cd: number[] };
  /**
   * Long Shadow (shadow.ts): damage dealt to the boss that cannot fall, the
   * clock of the next draft pick, how many chests it has shed, and true once
   * the three minutes are up. Absent in every other mode.
   */
  dmg?: number;
  draft?: number;
  shed?: number;
  over?: boolean;
}

/** The run's random numbers. Each step loads the world's seed into it and stores it back. */
export const R = new Rand(1);
/** Draws for the particles of a generation 5 night (World.vs). */
const VR = new Rand(1);
useRand(R);
useOmenRand(R);

/** Worked out once per step: the keeper's stats, and the power of each awake bond (1, or 2 once both weapons are evolved). */
export const K: { st: Stats; bp: Partial<Record<BondId, number>> } = { st: stats("wren", {}), bp: {} };

export function newWorld(mode: RunMode, keeper: KeeperId, moon: number, seed: number, shop: Levels = {}, gen = 2, skillLv = 1, night = 1): World {
  const st = stats(keeper, {}, shop);
  const start = WEAPONS.find((w) => w.id === ({ wren: "flare", oren: "arrows", bram: "bell", ivy: "thorns", sable: "fireflies" } as const)[keeper])!;
  // Head start (workshop): extra opening picks, each a level the keeper already has.
  const head = forkPicks(shop);
  return {
    mode,
    gen,
    ...(night > 1 && gen >= 6 ? { night } : {}),
    om: newOmens(mode === "endless" ? ENDLESS_START : 0),
    keeper,
    moon,
    rs: seed >>> 0,
    ...(gen >= 5 ? { vs: (seed ^ 0x6d2b79f5) >>> 0 } : {}),
    t: mode === "endless" ? ENDLESS_START : 0,
    kills: 0,
    bosses: 0,
    chests: 0,
    gold: 0,
    level: (mode === "endless" ? 4 : 1) + head,
    xp: 0,
    pending: (mode === "endless" ? 3 : 0) + head,
    rerolls: 3 + lv(shop, "candles") + forkRerolls(shop) + starRerolls(shop),
    shop: { ...shop },
    x: 0,
    y: 0,
    hp: st.maxHp,
    inv: 0,
    fx0: 1,
    fy0: 0,
    // Brass Thimble: the first weapon starts higher.
    weapons: { [start.id]: 1 + tv(shop, "thimble", THIMBLE) },
    charms: {},
    awake: [],
    limit: {},
    relics: [],
    relicOffer: [],
    relicDue: 0,
    t0: mode === "endless" ? ENDLESS_START : 0,
    bonds: [],
    reso: 0,
    lampUsed: false,
    cds: {},
    enemies: [],
    gems: [],
    items: [],
    shots: [],
    rings: [],
    patches: [],
    strikes: [],
    fx: [],
    nextId: 1,
    spawnAcc: 0,
    nextElite: mode === "endless" ? ENDLESS_START + 20 : 60,
    nextBoss: mode === "endless" ? ENDLESS_START + BOSS_EVERY : BOSS_EVERY,
    bossCount: 0,
    nextEvent: mode === "endless" ? ENDLESS_START + 30 : 120,
    eventN: 0,
    thornA: 0,
    dawn: false,
    dead: false,
    windUsed: false,
    hurtAt: -1,
    firstHurt: -1,
    codex: {},
    viewR: 420,
    ev: [],
    ...(gen >= 4 ? { banish: BANISHES + forkBanish(shop) + tv(shop, "ink", INK), banned: [] } : {}),
    // Sun Pin: the skill starts the night ready.
    ...(gen >= 5 ? { sk: { ...newSkill(keeper, skillLv), ...(tv(shop, "sunpin", SUNPIN) > 0 ? { cd: 0 } : {}) } } : {}),
    // Long Shadow has no props or ember coins: its ring is the whole night.
    ...(gen >= ARSENAL_GEN && mode !== "shadow" ? { props: [], nextProp: (mode === "endless" ? ENDLESS_START : 0) + PROP_FIRST, coins: 0 } : {}),
  };
}

/** Seconds into the night before the first prop stands at the edge of the light. */
/**
 * The first rules generation with the longer base pickup reach. On a phone a player
 * kites and leaves sparks behind; 42 pixels made the first minutes feel slow.
 */
export const REACH_GEN = 9;

/** How near sparks, coins and the companion's gleaning start pulling in, before the Magnet charm and workshop. */
export function pickupReach(w: World): number {
  return (w.gen >= REACH_GEN ? 60 : 42) * K.st.magnet;
}

export const PROP_FIRST = 25;

/** Banishes a run starts with (generation 4 on). */
export const BANISHES = 2;

/** The run's own random numbers, for things outside the step such as level-up offers. */
export function withRng<T>(w: World, fn: (r: Rand) => T): T {
  R.s = w.rs;
  const out = fn(R);
  w.rs = R.s;
  return out;
}

/**
 * Deals a Weekly's edicts to a new run: the night starts full by their measure
 * (Glass Lantern halves Max HP) and Marked brings the first elite forward too.
 */
export function applyEdicts(w: World, edicts: readonly Edict[]): void {
  w.edicts = [...edicts];
  w.hp = statsOf(w).maxHp;
  w.nextElite *= edictMods(w).elite;
}

export function statsOf(w: World): Stats {
  return edictStats(w, skillStats(w.keeper, w.sk, applyBoon(w, stats(w.keeper, w.charms, w.shop, w.relics))));
}

/** A weapon's numbers right now: level, charms, relics, evolution, limit break and Resonance. */
export function weaponNow(w: World, id: WeaponId, st: Stats = statsOf(w)): WStat {
  const s = weaponFinal(id, lv(w.weapons, id), st, w.awake.includes(id), lv(w.limit, id));
  if (inStar(w, id)) s.dmg *= STAR_DMG;
  if (id === "thorns" && w.reso > 0) {
    // Evolved Resonance (power 2) spins 3x and reaches 80% wider.
    const p = Math.max(1, bondPower(w.weapons, w.awake, "resonance"));
    s.speed *= 1 + p;
    s.area *= 1 + 0.4 * p;
  }
  return s;
}

export function playerSpeed(w: World): number {
  return 105 * statsOf(w).speed;
}

export function bossAlive(w: World): Enemy | null {
  for (const e of w.enemies) if (e.boss && e.hp > 0) return e;
  return null;
}

/**
 * For saving: the world without the short-lived things. A skill's damaging
 * waves and its shots stay, with the enemies they have already hit, because
 * the player paid a full cooldown for them and a reload must not cancel them.
 * Moonbeams and Moon Pools stay for the same reason: their weapon's cooldown
 * is already running. Lightning bolts are only a picture and go (except in Long Shadow,
 * where a Falling Star still on its way keeps its damage).
 */
export function snapshot(w: World): World {
  // Long Shadow and the Weekly keep everything in flight on a reload (a boss's
  // orbs too), so a run plays on exactly as if it had never stopped and a pause
  // never dodges a volley. The Daily keeps its older reload rules, so players on
  // an old page and a new one still resume a day's run the same way.
  const all = w.mode === "shadow" || w.mode === "weekly";
  return {
    ...w,
    shots: all ? w.shots : w.shots.filter((s) => s.skill),
    rings: all ? w.rings : w.rings.filter((r) => r.k === "skill" && r.dmg > 0),
    patches: all ? w.patches : w.patches.filter((p) => p.pl),
    strikes: all ? w.strikes : [],
    fx: [],
    ev: [],
    ...(w.zaps ? { zaps: [] } : {}),
  };
}

/** Sparks of light, for screen effects that ride along with the night. */
export function fx(w: World, x: number, y: number, n: number, color: string, speed = 90, size = 3): void {
  // Before generation 5 the particles share the gameplay stream; older saves and dailies keep that.
  const r = w.vs === undefined ? R : VR;
  if (w.vs !== undefined) VR.s = w.vs;
  for (let i = 0; i < n && w.fx.length < 260; i++) {
    const a = r.next() * Math.PI * 2;
    const s = speed * (0.3 + r.next() * 0.7);
    w.fx.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.35 + r.next() * 0.35, color, size });
  }
  if (w.vs !== undefined) w.vs = VR.s;
}

/**
 * Ranked races (the Daily and Long Shadow) play at one fixed reach, so aim,
 * spawns and Flash Powder never depend on the screen size.
 */
export const RACE_VIEW = 700;
/**
 * Half the side of the box Flash Powder clears in a race: fixed, so it clears
 * the same shadows on every screen. About what a phone shows lengthwise and a
 * laptop shows across.
 */
export const RACE_FLASH = 320;

/** The fixed Flash Powder box of a race. */
export function raceView(): { hw: number; hh: number } {
  return { hw: RACE_FLASH, hh: RACE_FLASH };
}

/**
 * The choices a run's drafts leave out: the player's banishes and, in Long
 * Shadow, Moth Lure past rank 1. That mode has no XP or coins to pull in, so
 * only the first rank counts there, as the evolution that pairs with it.
 */
export function draftBanned(w: World): readonly string[] {
  const b = w.banned ?? [];
  return w.mode === "shadow" && lv(w.charms, "moth") > 0 ? [...b, "moth"] : b;
}
