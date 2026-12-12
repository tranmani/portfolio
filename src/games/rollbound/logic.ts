/**
 * Rollbound rules: the run state, how dice score, how a fight turns, and the
 * rooms between fights. Pure functions over plain JSON, so a run saves as is
 * and the tests can play whole runs without a browser.
 */
import { Rand } from "../core/rng";
import { setupKit } from "./kits";
import { LANES, floorRamp, floorsOf, makeMap, type MapNode } from "./map";
import {
  ACTS,
  BOSSES,
  BOSS_RULES,
  CHARMS,
  ELITES,
  FOES,
  HANDS,
  MAX_CHARMS,
  MODS,
  POTIONS,
  ROOMS_PER_ACT,
  ROOM_INFO,
  SHRINES,
  handById,
  type FoeDef,
  type HandId,
  type Intent,
  type Mod,
  type Room,
  type Shape,
} from "./content";

export interface Face {
  n: number;
  mod?: Mod;
}
export type Die = Face[];

export interface Foe {
  id: string;
  name: string;
  shape: Shape;
  color: string;
  hp: number;
  max: number;
  /** Flat damage cut from every strike. */
  armor: number;
  /** Block that soaks damage until the foe's next turn. */
  guard: number;
  str: number;
  burn: number;
  chill: boolean;
  move: number;
  moves: Intent[];
  elite?: boolean;
  rule?: string;
  /** Damage scale for this foe's moves. */
  scale: number;
}

export interface Fight {
  foe: Foe;
  /** Face index showing on each die. */
  faces: number[];
  held: boolean[];
  rerolls: number;
  turn: number;
  strikes: number;
  /** Die that cannot be rerolled this turn (the Warden's chains), or -1. */
  chained: number;
  keen: boolean;
  jinx: number;
  /** Damage taken in this fight. */
  hurt: number;
}

export type Phase = "doors" | "fight" | "reward" | "shop" | "rest" | "shrine" | "won" | "dead";

export type OfferKind = "charm" | "face" | "tome" | "potion" | "hp" | "forge" | "heal" | "gold";

export interface Offer {
  kind: OfferKind;
  id: string;
  price: number;
  sold?: boolean;
}

export interface Run {
  v: 1;
  seed: number;
  /** Random id of this attempt, so its Soul Shards are paid once. Old saves have none. */
  uid?: number;
  /** Generator state. */
  rs: number;
  kit: string;
  peril: number;
  /** Act index from 0; 3 and up is Endless. */
  act: number;
  room: number;
  endless: boolean;
  hp: number;
  max: number;
  armor: number;
  burn: number;
  gold: number;
  crit: number;
  dice: Die[];
  charms: string[];
  potions: string[];
  tomes: { [k in HandId]?: number };
  phase: Phase;
  /** This act's map, and the node the hero stands on (-1 before the first floor). */
  map: MapNode[];
  at: number;
  /** Nodes walked on this act's map, oldest first. */
  path?: number[];
  fight: Fight | null;
  offers: Offer[];
  shrine: string | null;
  lastFoe: string;
  /** The next fight is an elite (the Lost Purse's owner). */
  hunted: boolean;
  /** What the last fight was, for the reward screen. */
  won: Room | null;
  score: number;
  kills: number;
  bosses: number;
  floors: number;
  turns: number;
  bestHit: number;
  fives: number;
  dealt: number;
  flawless: number;
  /** The win is already counted in the lifetime records. */
  banked?: boolean;
  /** Talent ranks that act inside battles and shops (none in the Daily). */
  perks?: { ward?: number; quick?: number; haggle?: number };
}

// ---- Setup ----

const plain = (): Die => [1, 2, 3, 4, 5, 6].map((n) => ({ n }));

export function newRun(seed: number, kit: string, peril: number): Run {
  const r: Run = {
    v: 1,
    seed,
    rs: seed ^ 0x9e3779b9,
    kit,
    peril,
    act: 0,
    room: 0,
    endless: false,
    hp: 60,
    max: 60,
    armor: 0,
    burn: 0,
    gold: 10,
    crit: 0.05,
    dice: [plain(), plain(), plain(), plain(), plain()],
    charms: [],
    potions: [],
    tomes: {},
    phase: "doors",
    map: [],
    at: -1,
    fight: null,
    offers: [],
    shrine: null,
    lastFoe: "",
    hunted: false,
    won: null,
    score: 0,
    kills: 0,
    bosses: 0,
    floors: 0,
    turns: 0,
    bestHit: 0,
    fives: 0,
    dealt: 0,
    flawless: 0,
  };
  setupKit(r);
  r.potions = r.potions.slice(0, potionSlots(r));
  if (peril >= 4) r.max -= 8;
  r.hp = r.max;
  r.map = mapFor(r);
  return r;
}

/** Runs fn with the run's generator and stores its state back. */
export function withRng<T>(r: Run, fn: (g: Rand) => T): T {
  const g = new Rand(r.rs);
  const out = fn(g);
  r.rs = g.s;
  return out;
}

export const has = (r: Run, id: string): boolean => r.charms.includes(id);
export const potionSlots = (r: Run): number => (r.peril >= 8 ? 2 : 3);
export const baseRerolls = (r: Run): number => 2 + (has(r, "spare") ? 1 : 0) - (r.kit === "reaver" ? 1 : 0);
export const loopOf = (r: Run): number => Math.floor(r.act / ACTS);
export const actName = (r: Run): string => (r.act < ACTS || !r.endless ? `Act ${Math.min(r.act, ACTS - 1) + 1}` : `Endless ${r.act - ACTS + 1}`);

// ---- Map ----

export const mapFor = (r: Run): MapNode[] => withRng(r, (g) => makeMap(g, ROOMS_PER_ACT, r.peril));

const LEGACY_BOSS_ROOM = 5;

/** Gives a save from before the map existed a map for its act. */
export function ensureMap(r: Run): void {
  if (Array.isArray(r.map) && r.map.length) return;
  // Old saves had six rooms per act with the boss in room 5. A boss fight or an
  // unclaimed boss reward moves to the new boss floor so it is not fought twice.
  if (r.room === LEGACY_BOSS_ROOM) r.room = ROOMS_PER_ACT - 1;
  // A separate generator, so upgrading a save mid-fight leaves the dice and crits it would have rolled.
  r.map = makeMap(new Rand((r.seed ^ 0x5bd1e995) + r.act * 7919 + r.room), ROOMS_PER_ACT, r.peril);
  r.at = -1;
  r.path = [];
  // A save made at the old door picker keeps the rooms it was offered on this floor.
  const doors = (r as { doors?: unknown }).doors;
  if (r.phase === "doors" && Array.isArray(doors)) {
    const keep = doors.filter((d): d is Room => typeof d === "string" && d !== "boss" && d in ROOM_INFO);
    const floor = r.map.filter((n) => n.r === r.room && n.room !== "boss");
    // A floor with fewer rooms than the save offered gains rooms in free lanes.
    for (let lane = 0; floor.length && floor.length < keep.length && lane < LANES; lane++) {
      if (floor.some((n) => n.c === lane)) continue;
      const node: MapNode = { r: r.room, c: lane, room: "fight", next: [...floor[0]!.next] };
      r.map.push(node);
      floor.push(node);
    }
    floor.sort((a, b) => a.c - b.c);
    if (keep.length) floor.forEach((n, k) => (n.room = keep[k % keep.length]!));
  }
  delete (r as { doors?: unknown }).doors;
}

/** The map nodes the hero can walk to now. */
export function nextNodes(r: Run): number[] {
  if (r.phase !== "doors") return [];
  const here = r.map[r.at];
  if (here && here.r === r.room - 1) return here.next;
  // Start of an act (or an old save): any room on this floor.
  return r.map.flatMap((n, i) => (n.r === Math.min(r.room, floorsOf(r.map) - 1) ? [i] : []));
}

export function enter(r: Run, node: number): void {
  if (!nextNodes(r).includes(node)) return;
  r.at = node;
  (r.path ??= []).push(node);
  let room = r.map[node]!.room;
  r.floors++;
  r.won = null;
  if (r.hunted && room === "fight") room = "elite";
  if (room === "elite") r.hunted = false;
  if (room === "fight" || room === "elite" || room === "boss") startFight(r, room);
  else if (room === "shop") {
    r.offers = shopOffers(r);
    r.phase = "shop";
  } else if (room === "rest") r.phase = "rest";
  else {
    r.shrine = withRng(r, (g) => g.pick(SHRINES).id);
    r.phase = "shrine";
  }
}

/** Leaves a shop, campfire or shrine, or a finished reward, for the next doors. */
export function moveOn(r: Run): void {
  if (r.phase === "won" || r.phase === "dead" || r.phase === "fight" || r.phase === "doors") return;
  r.room++;
  if (r.room >= floorsOf(r.map)) {
    r.room = 0;
    r.act++;
    r.at = -1;
  }
  r.offers = [];
  r.shrine = null;
  r.fight = null;
  if (!r.endless && r.act >= ACTS) {
    r.phase = "won";
    r.score += 3000;
    return;
  }
  r.phase = "doors";
  if (r.room === 0) {
    r.map = mapFor(r);
    r.path = [];
  }
}

/** Passes on a reward. */
export function skip(r: Run): void {
  if (r.phase !== "reward") return;
  r.gold += 8;
  moveOn(r);
}

// ---- Fights ----

/** The in-act ramp, only on full-length acts: an act saved before maps grew keeps its old balance. */
function ramp(r: Run, boss: boolean): { hp: number; hit: number } {
  return floorsOf(r.map) >= ROOMS_PER_ACT ? floorRamp(r.room, boss) : { hp: 1, hit: 1 };
}

function hpScale(r: Run, boss: boolean): number {
  let s = 1;
  if (r.peril >= 1) s *= 1.1;
  if (r.peril >= 7) s *= 1.15;
  if (boss && r.peril >= 10) s *= 1.25;
  return s * Math.pow(1.75, loopOf(r)) * ramp(r, boss).hp;
}

function hitScale(r: Run, boss = false): number {
  return (r.peril >= 3 ? 1.1 : 1) * Math.pow(1.4, loopOf(r)) * ramp(r, boss).hit;
}

export function makeFoe(r: Run, def: FoeDef, rule?: string): Foe {
  const max = Math.round(def.hp * hpScale(r, !!def.boss));
  return {
    id: def.id,
    name: def.name,
    shape: def.shape,
    color: def.color,
    hp: max,
    max,
    armor: Math.round((def.armor ?? 0) * Math.pow(1.5, loopOf(r))),
    guard: 0,
    str: 0,
    burn: 0,
    chill: false,
    move: 0,
    moves: def.moves,
    elite: def.elite,
    rule: rule ?? def.boss,
    scale: hitScale(r, !!def.boss),
  };
}

function startFight(r: Run, room: Room): void {
  const a = r.act % ACTS;
  const foe = withRng(r, (g) => {
    if (room === "boss") {
      if (r.act < ACTS) return makeFoe(r, BOSSES[a]!);
      return makeFoe(r, g.pick(BOSSES), g.pick(BOSS_RULES).id);
    }
    if (room === "elite") return makeFoe(r, ELITES[a]!);
    const pool = FOES[a]!.filter((f) => f.id !== r.lastFoe);
    return makeFoe(r, g.pick(pool));
  });
  r.lastFoe = foe.id;
  if (r.peril >= 9) foe.guard = Math.round(8 * foe.scale * (a + 1));
  r.fight = { foe, faces: r.dice.map(() => 0), held: r.dice.map(() => false), rerolls: 0, turn: 0, strikes: 0, chained: -1, keen: false, jinx: 0, hurt: 0 };
  r.won = room;
  r.phase = "fight";
  r.armor = 0;
  newTurn(r);
}

function rollFree(r: Run, f: Fight, g: Rand): void {
  for (let i = 0; i < r.dice.length; i++) if (!f.held[i]) f.faces[i] = g.int(0, 5);
}

/** Starts a player turn: burn, armor, rerolls and the free first roll. */
function newTurn(r: Run, ev: Ev[] = []): void {
  const f = r.fight!;
  f.turn++;
  r.turns++;
  if (f.turn > 1) {
    if (r.burn > 0) {
      hurtPlayer(r, r.burn, ev, true);
      ev.push({ t: "burn", who: "p", n: r.burn, tick: true });
      r.burn--;
      if (r.phase === "dead") return;
    }
    r.armor = has(r, "bulwark") ? Math.floor(r.armor / 2) : 0;
  }
  while (f.faces.length < r.dice.length) {
    f.faces.push(0);
    f.held.push(false);
  }
  f.held = r.dice.map(() => false);
  f.rerolls = Math.max(0, baseRerolls(r) - f.jinx - (f.foe.rule === "hollow" ? 1 : 0));
  if (f.turn === 1) {
    f.rerolls += r.perks?.quick ?? 0;
    r.armor += 3 * (r.perks?.ward ?? 0);
  }
  f.jinx = 0;
  f.chained = -1;
  withRng(r, (g) => rollFree(r, f, g));
  if (f.foe.rule === "chain") {
    let hi = 0;
    for (let i = 1; i < r.dice.length; i++) if (faceOf(r, i).n > faceOf(r, hi).n) hi = i;
    f.chained = hi;
    f.held[hi] = true;
  }
  ev.push({ t: "roll", fresh: true });
}

export const faceOf = (r: Run, i: number): Face => r.dice[i]![r.fight?.faces[i] ?? 0]!;

export function toggleHold(r: Run, i: number): boolean {
  const f = r.fight;
  if (!f || r.phase !== "fight" || i < 0 || i >= r.dice.length || i === f.chained) return false;
  f.held[i] = !f.held[i];
  return true;
}

export function reroll(r: Run, ev: Ev[]): boolean {
  const f = r.fight;
  if (!f || r.phase !== "fight" || f.rerolls <= 0 || f.held.every((x) => x)) return false;
  f.rerolls--;
  withRng(r, (g) => rollFree(r, f, g));
  ev.push({ t: "roll" });
  return true;
}

// ---- Scoring ----

export interface Score {
  hand: HandId;
  /** Die indexes that make the hand. */
  dice: number[];
  /** Values the dice count as, wilds resolved. */
  values: number[];
  base: number;
  mult: number;
  /** Product of the percentage boosts. */
  x: number;
  dmg: number;
  crit: number;
  forced: boolean;
}

interface Cand {
  hand: HandId;
  idx: number[];
}

/**
 * Every hand the numbers can make. When several dice share a number, the
 * enchanted ones come first, so a Rune or Crit face is always the one used.
 */
function candidates(vals: number[], pref: number[]): Cand[] {
  const at: number[][] = [[], [], [], [], [], [], []];
  vals.forEach((v, i) => at[v]!.push(i));
  for (const a of at) a.sort((x, y) => pref[y]! - pref[x]! || x - y);
  const out: Cand[] = [];
  let hi = 0;
  vals.forEach((v, i) => {
    if (v > vals[hi]! || (v === vals[hi]! && pref[i]! > pref[hi]!)) hi = i;
  });
  out.push({ hand: "high", idx: [hi] });
  for (let v = 1; v <= 6; v++) {
    const a = at[v]!;
    if (a.length >= 2) out.push({ hand: "pair", idx: a.slice(0, 2) });
    if (a.length >= 3) out.push({ hand: "three", idx: a.slice(0, 3) });
    if (a.length >= 4) out.push({ hand: "four", idx: a.slice(0, 4) });
    if (a.length >= 5) out.push({ hand: "five", idx: a.slice(0, 5) });
    for (let w = 1; w <= 6; w++) {
      if (w === v) continue;
      const b = at[w]!;
      if (w > v && a.length >= 2 && b.length >= 2) out.push({ hand: "two", idx: [...a.slice(0, 2), ...b.slice(0, 2)] });
      if (a.length >= 3 && b.length >= 2) out.push({ hand: "full", idx: [...a.slice(0, 3), ...b.slice(0, 2)] });
    }
  }
  for (let s = 1; s <= 3; s++) if ([0, 1, 2, 3].every((k) => at[s + k]!.length)) out.push({ hand: "small", idx: [0, 1, 2, 3].map((k) => at[s + k]![0]!) });
  for (let s = 1; s <= 2; s++) if ([0, 1, 2, 3, 4].every((k) => at[s + k]!.length)) out.push({ hand: "large", idx: [0, 1, 2, 3, 4].map((k) => at[s + k]![0]!) });
  return out;
}

const STRAIGHT: HandId[] = ["small", "large"];
const MANY: HandId[] = ["three", "full", "four", "five"];

/** Damage of one hand before crit. */
function price(r: Run, f: Fight, c: Cand, vals: number[], fog: boolean): Score {
  const h = handById(c.hand);
  const lv = r.tomes[c.hand] ?? 0;
  const used = c.idx.map((i) => vals[i]!);
  let base = h.base + lv * h.stepBase + used.reduce((a, b) => a + b, 0);
  let mult = h.mult + lv * h.stepMult;
  let forced = f.keen;
  for (const i of c.idx) {
    const m = fog ? undefined : faceOf(r, i).mod;
    if (m === "rune") mult += 1;
    if (m === "crit") forced = true;
  }
  if (has(r, "loaded")) base += 3 * used.filter((v) => v === 6).length;
  if (has(r, "odd") && used.every((v) => v % 2 === 1)) mult += 2;
  if (has(r, "even") && used.every((v) => v % 2 === 0)) mult += 2;
  if (has(r, "twins") && (c.hand === "pair" || c.hand === "two")) mult += 1.5;
  if (has(r, "eye") && MANY.includes(c.hand)) base += 10;
  if (has(r, "midas")) base += Math.min(10, Math.floor(r.gold / 10));
  if (has(r, "berserk")) mult += Math.floor((r.max - r.hp) / 10);
  let x = 1;
  if (has(r, "glass")) x *= 1.4;
  if (has(r, "stand") && r.hp < r.max * 0.3) x *= 1.5;
  if (has(r, "edge") && STRAIGHT.includes(c.hand)) x *= 1.5;
  if (has(r, "under") && c.hand === "high") x *= 3;
  if (has(r, "patience")) x *= 1 + 0.2 * f.rerolls;
  if (has(r, "frost") && (f.foe.chill || (!fog && r.dice.some((_, i) => faceOf(r, i).mod === "ice")))) x *= 1.25;
  if (has(r, "gambit") && f.strikes === 0) x *= 2;
  if (f.foe.rule === "mirror" && (c.hand === "pair" || c.hand === "two")) x *= 0.5;
  const crit = Math.min(1, r.crit + (has(r, "whet") ? 0.1 : 0));
  return { hand: c.hand, dice: c.idx, values: vals, base, mult, x, dmg: Math.round(base * mult * x), crit, forced };
}

/** Every way to give k wilds values 1 to 6, ignoring order (wilds are alike). */
function wildSets(k: number, from = 1): number[][] {
  if (k === 0) return [[]];
  const out: number[][] = [];
  for (let v = from; v <= 6; v++) for (const rest of wildSets(k - 1, v)) out.push([v, ...rest]);
  return out;
}

/** The best hand the dice showing now make. */
export function bestScore(r: Run): Score | null {
  const f = r.fight;
  if (!f) return null;
  const fog = f.foe.rule === "fog";
  const faces = r.dice.map((_, i) => faceOf(r, i));
  const wild = fog ? [] : faces.flatMap((fc, i) => (fc.mod === "wild" ? [i] : []));
  // Dice that share a number: Rune faces go first. Each hand is also tried with one
  // unused Crit face swapped in for a die of the same number, since one Crit is enough.
  const pref = faces.map((fc) => (fog || !fc.mod ? 0 : fc.mod === "rune" ? 3 : fc.mod === "crit" ? 2 : 1));
  const crits = fog ? [] : faces.flatMap((fc, i) => (fc.mod === "crit" ? [i] : []));
  // Rank by expected damage, so a guaranteed crit counts double.
  const worth = (s: Score) => s.dmg * (s.forced ? 2 : 1 + s.crit);
  let best: Score | null = null;
  for (const set of wildSets(wild.length)) {
    const vals = faces.map((fc) => fc.n);
    wild.forEach((i, k) => (vals[i] = set[k]!));
    for (const c0 of candidates(vals, pref)) {
      const tries = [c0];
      if (!c0.idx.some((i) => crits.includes(i)))
        for (const u of crits)
          for (let k = 0; k < c0.idx.length; k++)
            if (!c0.idx.includes(u) && vals[c0.idx[k]!] === vals[u]) tries.push({ hand: c0.hand, idx: c0.idx.map((j, n) => (n === k ? u : j)) });
      for (const c of tries) {
        const s = price(r, f, c, vals, fog);
        const d = best ? worth(s) - worth(best) : 1;
        if (!best || d > 1e-9 || (Math.abs(d) <= 1e-9 && HANDS.findIndex((h) => h.id === s.hand) > HANDS.findIndex((h) => h.id === best!.hand))) best = s;
      }
    }
  }
  return best;
}

// ---- Events, for the drawing and the sound ----

export type Ev =
  | { t: "roll"; fresh?: boolean }
  | { t: "strike"; n: number; crit: boolean; hand: HandId; echo: boolean; second: number }
  /** tick: the Burn deals n damage now; otherwise n stacks were just applied. */
  | { t: "burn"; who: "p" | "f"; n: number; tick: boolean }
  | { t: "gold"; n: number }
  | { t: "armor"; n: number }
  | { t: "heal"; who: "p" | "f"; n: number }
  | { t: "chill" }
  | { t: "hurt"; n: number; blocked: number }
  | { t: "thorns"; n: number }
  | { t: "foe"; kind: Intent["kind"]; n: number }
  | { t: "kill"; boss: boolean }
  | { t: "dead" }
  | { t: "potion"; id: string };

function hurtPlayer(r: Run, n: number, ev: Ev[], pierce = false): void {
  let blocked = 0;
  if (!pierce) {
    blocked = Math.min(r.armor, n);
    r.armor -= blocked;
    n -= blocked;
  }
  r.hp -= n;
  if (r.fight) r.fight.hurt += n;
  if (!pierce) ev.push({ t: "hurt", n, blocked });
  if (r.hp <= 0) {
    r.hp = 0;
    r.phase = "dead";
    ev.push({ t: "dead" });
  }
}

/** Damage to the foe through its Armor and Guard. Returns what reached its HP. */
function hitFoe(f: Fight, n: number, pierce = false): number {
  const foe = f.foe;
  if (!pierce) {
    n = Math.max(1, n - foe.armor);
    const g = Math.min(foe.guard, n);
    foe.guard -= g;
    n -= g;
  }
  foe.hp -= n;
  return n;
}

/** A foe move with its real numbers at this point of the run. */
export function resolveMove(r: Run, m: Intent): Intent {
  const foe = r.fight!.foe;
  const s = foe.scale;
  if (m.kind === "attack") return { kind: "attack", n: Math.round((m.n * s + foe.str) * (foe.chill ? 0.7 : 1)), hits: m.hits };
  if (m.kind === "guard" || m.kind === "heal") return { kind: m.kind, n: Math.round(m.n * s) };
  if (m.kind === "burn") return { kind: "burn", n: Math.round(m.n * Math.pow(1.3, loopOf(r))) };
  if (m.kind === "buff") return { kind: "buff", n: Math.round(m.n * (1 + 0.5 * (r.act % ACTS)) * Math.pow(1.4, loopOf(r))) };
  return { ...m };
}

/** The foe's next move with its real numbers, for the intent bubble. */
export function intentOf(r: Run): Intent | null {
  const f = r.fight;
  if (!f) return null;
  return resolveMove(r, f.foe.moves[f.foe.move % f.foe.moves.length]!);
}

/** Strikes with the dice as they lie, then the foe answers. */
export function strike(r: Run, ev: Ev[]): boolean {
  const f = r.fight;
  const s = bestScore(r);
  if (!f || !s || r.phase !== "fight") return false;
  const foe = f.foe;
  const fog = foe.rule === "fog";
  // Faces that work when they show.
  if (!fog)
    for (let i = 0; i < r.dice.length; i++) {
      const m = faceOf(r, i).mod;
      if (m === "gold") {
        const n = 3 + (has(r, "coin") ? 2 : 0);
        r.gold += n;
        ev.push({ t: "gold", n });
      } else if (m === "shield") {
        const n = 5 + (has(r, "tower") ? 3 : 0);
        r.armor += n;
        ev.push({ t: "armor", n });
      } else if (m === "heal") healPlayer(r, 3, ev);
      else if (m === "fire") {
        foe.burn += 3;
        ev.push({ t: "burn", who: "f", n: 3, tick: false });
      } else if (m === "ice" && !foe.chill) {
        foe.chill = true;
        ev.push({ t: "chill" });
      }
    }
  const { crit, echo } = withRng(r, (g) => ({ crit: s.forced || g.chance(s.crit), echo: has(r, "echo") && g.chance(0.15) }));
  // The preview already counts Frostbite, including the chill the ice faces just laid on.
  const dmg = Math.round(s.dmg * (crit ? 2 : 1));
  const first = hitFoe(f, dmg);
  const second = echo ? hitFoe(f, dmg) : 0;
  const dealt = first + second;
  // The records use what got through Armor and Guard, both hits together; the
  // animation shows the Echo's share (second) on its own impact.
  ev.push({ t: "strike", n: dealt, crit, hand: s.hand, echo, second });
  r.dealt += dealt;
  r.bestHit = Math.max(r.bestHit, dealt);
  if (s.hand === "five") r.fives++;
  f.strikes++;
  f.keen = false;
  if (has(r, "fang")) healPlayer(r, Math.min(6, Math.round(dealt * 0.1)), ev);
  if (foe.rule === "thorny") {
    // Pierces Armor, so hurtPlayer stays silent; the event lets the HUD show the 2 HP land.
    ev.push({ t: "hurt", n: 2, blocked: 0 });
    hurtPlayer(r, 2, ev, true);
  }
  if ((r.phase as Phase) === "dead") return true;
  if (foe.hp <= 0) return winFight(r, ev);
  foeTurn(r, ev);
  return true;
}

function healPlayer(r: Run, n: number, ev: Ev[]): void {
  const got = Math.min(n, r.max - r.hp);
  if (got <= 0) return;
  r.hp += got;
  ev.push({ t: "heal", who: "p", n: got });
}

function foeTurn(r: Run, ev: Ev[]): void {
  const f = r.fight!;
  const foe = f.foe;
  if (foe.burn > 0) {
    const n = foe.burn * (has(r, "ember") ? 2 : 1);
    hitFoe(f, n, true);
    r.dealt += n;
    ev.push({ t: "burn", who: "f", n, tick: true });
    foe.burn--;
    if (foe.hp <= 0) {
      winFight(r, ev);
      return;
    }
  }
  foe.guard = 0;
  const m = intentOf(r)!;
  foe.move++;
  if (m.kind === "attack") {
    for (let k = 0; k < (m.hits ?? 1) && r.phase !== "dead" && foe.hp > 0; k++) {
      hurtPlayer(r, m.n, ev);
      if (has(r, "thorns")) {
        const n = hitFoe(f, 4, true);
        r.dealt += n;
        ev.push({ t: "thorns", n });
      }
    }
    foe.chill = false;
  } else if (m.kind === "guard") foe.guard += m.n;
  else if (m.kind === "buff") foe.str += m.n;
  else if (m.kind === "jinx") f.jinx += m.n;
  else if (m.kind === "heal") {
    const got = Math.min(m.n, foe.max - foe.hp);
    foe.hp += got;
    ev.push({ t: "heal", who: "f", n: got });
  } else if (m.kind === "burn") r.burn += m.n;
  ev.push({ t: "foe", kind: m.kind, n: m.n * (m.hits ?? 1) });
  if (r.phase === "dead") return;
  if (foe.hp <= 0) {
    winFight(r, ev);
    return;
  }
  if (foe.rule === "hollow") {
    const got = Math.min(Math.round(foe.max * 0.04), foe.max - foe.hp);
    if (got > 0) {
      foe.hp += got;
      ev.push({ t: "heal", who: "f", n: got });
    }
  }
  if (foe.rule === "tithe" && r.gold > 0) {
    const n = Math.min(2, r.gold);
    r.gold -= n;
    foe.armor += n;
  }
  newTurn(r, ev);
}

function winFight(r: Run, ev: Ev[]): boolean {
  const f = r.fight!;
  const room = r.won ?? "fight";
  const boss = room === "boss";
  f.foe.hp = 0;
  r.kills++;
  r.score += Math.round(f.foe.max * (1 + 0.15 * r.peril)) + (boss ? 500 * (r.act + 1) : 0);
  ev.push({ t: "kill", boss });
  const a = r.act % ACTS;
  let gold = withRng(r, (g) => (boss ? 60 + a * 30 : room === "elite" ? 26 + a * 12 + g.int(0, 6) : 9 + a * 6 + g.int(0, 5)));
  if (has(r, "piggy")) gold += Math.min(6, Math.floor(r.gold / 5));
  r.gold += gold;
  ev.push({ t: "gold", n: gold });
  if (f.hurt === 0) r.flawless++;
  if (boss) {
    r.bosses++;
    // A boss down: +5 max HP and half the missing HP back.
    r.max += 5;
    const back = 5 + Math.round((r.max - r.hp - 5) / 2);
    r.hp += back;
    ev.push({ t: "heal", who: "p", n: back });
  }
  r.armor = 0;
  r.burn = 0;
  r.offers = rewards(r, room);
  r.phase = "reward";
  return true;
}

// ---- Rewards, shop and the rest ----

const charmPool = (r: Run, rare: boolean): string[] => CHARMS.filter((c) => !r.charms.includes(c.id) && (rare || !c.rare)).map((c) => c.id);

function pickCharm(r: Run, g: Rand, rare: boolean, not: string[] = []): string | null {
  const pool = charmPool(r, rare).filter((id) => !not.includes(id));
  if (!pool.length) return null;
  // Rare charms come first when a boss or elite pays out.
  const rares = pool.filter((id) => CHARMS.find((c) => c.id === id)!.rare);
  return rare && rares.length && g.chance(0.6) ? g.pick(rares) : g.pick(pool);
}

function rewards(r: Run, room: Room): Offer[] {
  return withRng(r, (g) => {
    const out: Offer[] = [];
    const charms: string[] = [];
    // A full belt gets other loot instead of charms it could not take.
    const want = r.charms.length >= MAX_CHARMS ? 0 : room === "boss" ? 3 : room === "elite" ? 1 : 0;
    for (let i = 0; i < want; i++) {
      const c = pickCharm(r, g, true, charms);
      if (c) {
        charms.push(c);
        out.push({ kind: "charm", id: c, price: 0 });
      }
    }
    while (out.length < 3) {
      const k = g.weighted<OfferKind>([
        ["face", 30],
        ["tome", 30],
        ["potion", 14],
        ["hp", 12],
        ["charm", 10],
      ]);
      if (k === "charm") {
        const c = pickCharm(r, g, false, charms);
        if (!c) continue;
        charms.push(c);
        out.push({ kind: "charm", id: c, price: 0 });
      } else if (k === "face") {
        const m = g.pick(MODS).id;
        if (!out.some((o) => o.kind === "face" && o.id === m)) out.push({ kind: "face", id: m, price: 0 });
      } else if (k === "tome") {
        const h = g.pick(HANDS).id;
        if (!out.some((o) => o.kind === "tome" && o.id === h)) out.push({ kind: "tome", id: h, price: 0 });
      } else if (k === "potion") {
        if (!out.some((o) => o.kind === "potion")) out.push({ kind: "potion", id: g.pick(POTIONS).id, price: 0 });
      } else if (!out.some((o) => o.kind === "hp")) out.push({ kind: "hp", id: "hp", price: 0 });
    }
    return out;
  });
}

export const shopMark = (r: Run): number => (r.peril >= 2 ? 1.15 : 1) * (1 + 0.1 * (r.act % ACTS)) * (1 - 0.05 * (r.perks?.haggle ?? 0));

function shopOffers(r: Run): Offer[] {
  const k = shopMark(r);
  const p = (n: number) => Math.round(n * k);
  return withRng(r, (g) => {
    const out: Offer[] = [];
    const seen: string[] = [];
    for (let i = 0; i < 2; i++) {
      const c = pickCharm(r, g, g.chance(0.2), seen);
      if (!c) continue;
      seen.push(c);
      out.push({ kind: "charm", id: c, price: p(CHARMS.find((x) => x.id === c)!.rare ? 85 : 55) });
    }
    const m1 = g.pick(MODS).id;
    let m2 = g.pick(MODS).id;
    if (m2 === m1) m2 = MODS[(MODS.findIndex((m) => m.id === m1) + 3) % MODS.length]!.id;
    out.push({ kind: "face", id: m1, price: p(28) }, { kind: "face", id: m2, price: p(28) });
    out.push({ kind: "tome", id: g.pick(HANDS).id, price: p(32) });
    out.push({ kind: "potion", id: g.pick(POTIONS).id, price: p(18) });
    out.push({ kind: "forge", id: "forge", price: p(22) });
    out.push({ kind: "heal", id: "heal", price: p(20) });
    return out;
  });
}

/** Can this offer be taken now? Faces and forges also need a die and a face. */
export function canTake(r: Run, o: Offer): boolean {
  if (o.sold || r.gold < o.price) return false;
  if (o.kind === "charm") return r.charms.length < MAX_CHARMS;
  if (o.kind === "potion") return r.potions.length < potionSlots(r);
  if (o.kind === "heal") return r.hp < r.max;
  return true;
}

export interface Pick {
  die: number;
  face: number;
  n?: number;
}

/** Takes a reward or buys a shop item. Faces and forges carry the die and face picked. */
export function take(r: Run, i: number, at?: Pick): boolean {
  const o = r.offers[i];
  if (!o || !canTake(r, o)) return false;
  if ((o.kind === "face" || o.kind === "forge") && (!at || !r.dice[at.die]?.[at.face])) return false;
  if (o.kind === "forge" && (!at?.n || at.n < 1 || at.n > 6)) return false;
  r.gold -= o.price;
  o.sold = true;
  if (o.kind === "charm") {
    r.charms.push(o.id);
    if (o.id === "sixth") addSixth(r);
    if (o.id === "glass") {
      r.max = Math.max(10, r.max - 10);
      r.hp = Math.min(r.hp, r.max);
    }
  } else if (o.kind === "face") r.dice[at!.die]![at!.face]!.mod = o.id as Mod;
  else if (o.kind === "forge") r.dice[at!.die]![at!.face]!.n = at!.n!;
  else if (o.kind === "tome") r.tomes[o.id as HandId] = (r.tomes[o.id as HandId] ?? 0) + 1;
  else if (o.kind === "potion") r.potions.push(o.id);
  else if (o.kind === "hp") {
    r.max += 6;
    r.hp += 6;
  } else if (o.kind === "heal") r.hp = Math.min(r.max, r.hp + 20);
  if (r.phase === "reward") moveOn(r);
  return true;
}

function addSixth(r: Run): void {
  r.dice.push(plain());
  if (r.fight) {
    r.fight.faces.push(0);
    r.fight.held.push(false);
  }
}

/** Share of max HP a Campfire heals: Peril 6 cuts it. */
export const restHeal = (r: Run): number => (r.peril >= 6 ? 0.2 : 0.3);

export function rest(r: Run, choice: "heal" | "forge" | "study", at?: Pick | HandId): boolean {
  if (r.phase !== "rest") return false;
  if (choice === "heal") r.hp = Math.min(r.max, r.hp + Math.round(r.max * restHeal(r)));
  else if (choice === "forge") {
    const p = at as Pick | undefined;
    if (!p || !r.dice[p.die]?.[p.face] || !p.n) return false;
    r.dice[p.die]![p.face]!.n = p.n;
  } else {
    const h = at as HandId | undefined;
    if (!h || !HANDS.some((x) => x.id === h)) return false;
    r.tomes[h] = (r.tomes[h] ?? 0) + 1;
  }
  moveOn(r);
  return true;
}

/** Shrine choices. Returns a line saying what happened, or null if the choice is not possible. */
export function shrine(r: Run, yes: boolean, at?: Pick | HandId): string | null {
  if (r.phase !== "shrine") return null;
  let line = "You walk on.";
  if (yes) {
    const id = r.shrine;
    if (id === "altar") {
      const c = withRng(r, (g) => pickCharm(r, g, true));
      if (!c || r.hp <= 12 || r.charms.length >= MAX_CHARMS) return null;
      r.hp -= 12;
      r.charms.push(c);
      if (c === "sixth") addSixth(r);
      if (c === "glass") {
        r.max = Math.max(10, r.max - 10);
        r.hp = Math.min(r.hp, r.max);
      }
      line = `The hand closes. -12 HP, +${CHARMS.find((x) => x.id === c)!.name}.`;
    } else if (id === "fountain") {
      r.max += 8;
      r.hp = Math.min(r.max, r.hp + 8);
      line = "+8 max HP.";
    } else if (id === "forge") {
      const p = at as Pick | undefined;
      if (!p || !r.dice[p.die]?.[p.face] || r.hp <= 10) return null;
      r.hp -= 10;
      r.dice[p.die]![p.face]!.mod = "wild";
      line = "-10 HP. The face turns Wild.";
    } else if (id === "purse") {
      r.gold += 45;
      r.hunted = true;
      line = "+45 gold. Footsteps follow you: your next fight is an elite.";
    } else if (id === "scribe") {
      const h = at as HandId | undefined;
      if (!h || r.gold < 30) return null;
      r.gold -= 30;
      r.tomes[h] = (r.tomes[h] ?? 0) + 2;
      line = `-30 gold. ${handById(h).name} +2 levels.`;
    }
  } else if (r.shrine === "fountain") {
    r.hp = Math.min(r.max, r.hp + Math.round(r.max * 0.5));
    line = "You drink and rest. +50% HP.";
  }
  moveOn(r);
  return line;
}

export function usePotion(r: Run, i: number, ev: Ev[]): boolean {
  const id = r.potions[i];
  if (!id) return false;
  const f = r.fight;
  const inFight = r.phase === "fight" && !!f;
  if (id !== "heal" && !inFight) return false;
  if (id === "heal") {
    if (r.hp >= r.max) return false;
    healPlayer(r, 15, ev);
  } else if (id === "sharp") f!.keen = true;
  else if (id === "sand") f!.rerolls += 2;
  else if (id === "flask") {
    f!.foe.burn += 8;
    ev.push({ t: "burn", who: "f", n: 8, tick: false });
  } else if (id === "iron") {
    r.armor += 12;
    ev.push({ t: "armor", n: 12 });
  }
  r.potions.splice(i, 1);
  ev.push({ t: "potion", id });
  return true;
}

/** After the final boss: carry on into Endless. */
export function goEndless(r: Run): void {
  if (r.phase !== "won") return;
  r.endless = true;
  r.phase = "doors";
  r.room = 0;
  r.at = -1;
  r.map = mapFor(r);
  r.path = [];
}
