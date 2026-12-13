/**
 * Rollbound rules: the run state, how dice score, how a fight turns, and the
 * rooms between fights. Pure functions over plain JSON, so a run saves as is
 * and the tests can play whole runs without a browser.
 */
import { Rand } from "../core/rng";
import { setupKit } from "./kits";
import { bestScore, handLevel } from "./score";
import { LANES, floorRamp, floorsOf, makeMap, type MapNode } from "./map";
import { bountyStrike, bountyWin, dealBounty, type BountyState } from "./bounty";
import {
  ACTS,
  BOSSES,
  BOSS_RAGE,
  BOSS_RULES,
  CHARMS,
  ELITES,
  ELITE_ALTS,
  AFFIXES,
  affixById,
  isHit,
  FOES,
  HANDS,
  MAX_CHARMS,
  MODS,
  POTIONS,
  ROOMS_PER_ACT,
  ROOM_INFO,
  SHRINES,
  type AffixId,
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
  /** Elite trait (see AFFIXES). Missing on saves from before traits. */
  affix?: AffixId;
  /** Gold it stole from you; paid back when it dies. */
  loot?: number;
  /** 2 once a boss is enraged at half HP (rules 3). */
  phase?: 2;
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
  /** A second chained die once an enraged Chains boss holds two, or -1. */
  chain2?: number;
  /** A reroll was used in this fight (for the Steady Hand bounty). */
  rolled?: boolean;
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

/**
 * Encounter ruleset. Bump it when the same seed would deal different fights,
 * so a Daily saved under the old rules is dealt again instead of mixing boards.
 */
export const RULES = 3;

/** First UTC day whose Daily is dealt under RULES; earlier Dailies keep rules 2. */
export const NEW_RULES_DAY = "2026-12-14";

/** Ruleset a Daily of this day (YYYY-MM-DD) is dealt under. */
export const dailyRules = (day: string): number => (day >= NEW_RULES_DAY ? RULES : 2);

/** The ruleset a run plays by: saves from before rules were stored count as 1. */
export const gen = (r: Run): number => r.rules ?? 1;

export interface Run {
  v: 1;
  /** Encounter ruleset the run was dealt under; saves from before it have none (1). */
  rules?: number;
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
  /** This act's bounty (rules 3). */
  bounty?: BountyState;
  /** Bounties met this run. */
  bounties?: number;
}

// ---- Setup ----

const plain = (): Die => [1, 2, 3, 4, 5, 6].map((n) => ({ n }));

export function newRun(seed: number, kit: string, peril: number, rules = RULES): Run {
  const r: Run = {
    v: 1,
    rules,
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
  dealBounty(r);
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
  if (room === "fight" || room === "elite" || room === "boss") startFight(r, room);
  else if (room === "shop") {
    r.offers = shopOffers(r);
    r.phase = "shop";
  } else if (room === "rest") r.phase = "rest";
  else {
    r.shrine = withRng(r, (g) => g.pick(SHRINES.filter((x) => (x.gen ?? 0) <= gen(r))).id);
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
    dealBounty(r);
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

/** Gives a foe its trait: a name prefix, and Armor for the Armored. */
export function addAffix(r: Run, foe: Foe, id: AffixId): void {
  foe.affix = id;
  foe.name = `${affixById(id)!.name} ${foe.name}`;
  if (id === "armored") foe.armor += Math.round((3 + 3 * (r.act % ACTS)) * Math.pow(1.5, loopOf(r)));
}

/** Starts a fight. duel: the Masked Duelist, an elite that always has a trait. */
export function startFight(r: Run, room: Room, duel = false): void {
  const a = r.act % ACTS;
  const foe = withRng(r, (g) => {
    if (room === "boss") {
      if (r.act < ACTS) return makeFoe(r, BOSSES[a]!);
      return makeFoe(r, g.pick(BOSSES), g.pick(BOSS_RULES).id);
    }
    const foe = room === "elite" ? makeFoe(r, g.pick([ELITES[a]!, ELITE_ALTS[a]!].filter((e) => e.id !== r.lastFoe))) : makeFoe(r, g.pick(FOES[a]!.filter((f) => f.id !== r.lastFoe)));
    // Elites from act 2 on carry a trait; in Endless any foe may.
    if (duel || (room === "elite" && (a > 0 || loopOf(r) > 0)) || (loopOf(r) > 0 && g.chance(0.35))) addAffix(r, foe, g.pick(AFFIXES).id);
    return foe;
  });
  r.lastFoe = foe.id;
  // Any elite settles a pursuit, whether it came from the map or from the Masked Duelist.
  if (room === "elite") r.hunted = false;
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
  f.chain2 = -1;
  withRng(r, (g) => rollFree(r, f, g));
  if (f.foe.rule === "chain") {
    let hi = 0;
    for (let i = 1; i < r.dice.length; i++) if (faceOf(r, i).n > faceOf(r, hi).n) hi = i;
    f.chained = hi;
    f.held[hi] = true;
    // Enraged, the chains take the next highest die as well.
    if (f.foe.phase === 2) {
      let hi2 = -1;
      for (let i = 0; i < r.dice.length; i++) if (i !== hi && (hi2 < 0 || faceOf(r, i).n > faceOf(r, hi2).n)) hi2 = i;
      if (hi2 >= 0) {
        f.chain2 = hi2;
        f.held[hi2] = true;
      }
    }
  }
  ev.push({ t: "roll", fresh: true });
}

export const faceOf = (r: Run, i: number): Face => r.dice[i]![r.fight?.faces[i] ?? 0]!;

/** True for a die the boss's chains hold this turn. */
export const isChained = (f: Fight, i: number): boolean => i === f.chained || i === (f.chain2 ?? -1);

export function toggleHold(r: Run, i: number): boolean {
  const f = r.fight;
  if (!f || r.phase !== "fight" || i < 0 || i >= r.dice.length || isChained(f, i)) return false;
  f.held[i] = !f.held[i];
  return true;
}

export function reroll(r: Run, ev: Ev[]): boolean {
  const f = r.fight;
  if (!f || r.phase !== "fight" || f.rerolls <= 0 || f.held.every((x) => x)) return false;
  f.rerolls--;
  f.rolled = true;
  withRng(r, (g) => rollFree(r, f, g));
  ev.push({ t: "roll" });
  return true;
}

// ---- Scoring lives in score.ts ----

export { bestScore, handLevel, type Score } from "./score";

// ---- Events, for the drawing and the sound ----

export type Ev =
  | { t: "roll"; fresh?: boolean }
  | { t: "strike"; n: number; crit: boolean; hand: HandId; lv: number; echo: boolean; second: number }
  /** tick: the Burn deals n damage now; otherwise n stacks were just applied. */
  | { t: "burn"; who: "p" | "f"; n: number; tick: boolean }
  | { t: "gold"; n: number }
  | { t: "armor"; n: number }
  | { t: "heal"; who: "p" | "f"; n: number }
  | { t: "chill" }
  /** back: retaliation from the hero's own strike (Thorny, Spiked), not a foe action. */
  | { t: "hurt"; n: number; blocked: number; back?: boolean }
  | { t: "thorns"; n: number }
  | { t: "steal"; n: number }
  | { t: "foe"; kind: Intent["kind"]; n: number }
  | { t: "kill"; boss: boolean }
  | { t: "dead" }
  | { t: "potion"; id: string }
  /** A boss reached half HP and is enraged. */
  | { t: "rage" }
  /** The act's bounty was met. */
  | { t: "bounty"; gold: number; hp: number };

/** Returns the HP it really took. A piercing hit stays silent unless loud is set. */
function hurtPlayer(r: Run, n: number, ev: Ev[], pierce = false, loud = !pierce): number {
  let blocked = 0;
  if (!pierce) {
    blocked = Math.min(r.armor, n);
    r.armor -= blocked;
    n -= blocked;
  }
  const lost = Math.max(0, Math.min(n, r.hp));
  r.hp -= n;
  if (r.fight) r.fight.hurt += n;
  if (loud) ev.push({ t: "hurt", n, blocked });
  if (r.hp <= 0) {
    r.hp = 0;
    r.phase = "dead";
    ev.push({ t: "dead" });
  }
  return lost;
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

/** Gold a steal move takes, at most. */
export const stealOf = (r: Run): number => 4 + 4 * (r.act % ACTS) + 4 * loopOf(r);
/** HP a Spiked foe costs you per attack. */
export const spikeOf = (r: Run): number => Math.round((2 + (r.act % ACTS)) * Math.pow(1.3, loopOf(r)));

/** A foe move with its real numbers at this point of the run. */
export function resolveMove(r: Run, m: Intent): Intent {
  const foe = r.fight!.foe;
  const s = foe.scale;
  if (isHit(m.kind)) return { kind: m.kind, n: Math.round((m.n * s + foe.str) * (foe.chill ? 0.7 : 1)), hits: m.hits };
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
  // The level this hit scored at, before any rage the hit sets off.
  ev.push({ t: "strike", n: dealt, crit, hand: s.hand, lv: handLevel(r, s.hand), echo, second });
  r.dealt += dealt;
  r.bestHit = Math.max(r.bestHit, dealt);
  if (s.hand === "five") r.fives++;
  f.strikes++;
  f.keen = false;
  if (has(r, "fang")) healPlayer(r, Math.min(6, Math.round(dealt * 0.1)), ev);
  bountyStrike(r, s.hand, dealt, ev);
  if (foe.rule === "thorny") {
    // Pierces Armor, so hurtPlayer stays silent; the event lets the HUD show the HP land.
    const n = foe.phase === 2 ? 4 : 2;
    ev.push({ t: "hurt", n, blocked: 0, back: true });
    hurtPlayer(r, n, ev, true);
  }
  if (foe.affix === "spiked" && r.phase === "fight") {
    const n = spikeOf(r);
    ev.push({ t: "hurt", n, blocked: 0, back: true });
    hurtPlayer(r, n, ev, true);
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
  // Half HP counts when the player's damage lands, even if the boss heals back above it this turn.
  let low = foe.hp <= foe.max / 2;
  const m = intentOf(r)!;
  foe.move++;
  if (isHit(m.kind)) {
    for (let k = 0; k < (m.hits ?? 1) && r.phase !== "dead" && foe.hp > 0; k++) {
      const took = hurtPlayer(r, m.n, ev, m.kind === "pierce", true);
      // Drain heals the foe by what got through; a Vampiric foe heals half of any hit.
      const back = Math.min(foe.max - foe.hp, (m.kind === "drain" ? took : 0) + (foe.affix === "vampiric" ? Math.round(took / 2) : 0));
      if (back > 0 && foe.hp > 0) {
        foe.hp += back;
        ev.push({ t: "heal", who: "f", n: back });
      }
      if (has(r, "thorns")) {
        const n = hitFoe(f, 4, true);
        r.dealt += n;
        ev.push({ t: "thorns", n });
        if (foe.hp <= foe.max / 2) low = true;
      }
    }
    // A thief killed by Thorns mid-swing takes nothing.
    if (m.kind === "steal" && r.phase !== "dead" && foe.hp > 0) {
      const n = Math.min(r.gold, stealOf(r));
      // An empty purse leaves only the hit; no theft to show.
      if (n > 0) {
        r.gold -= n;
        foe.loot = (foe.loot ?? 0) + n;
        ev.push({ t: "steal", n });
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
    const got = Math.min(Math.round(foe.max * (foe.phase === 2 ? 0.06 : 0.04)), foe.max - foe.hp);
    if (got > 0) {
      foe.hp += got;
      ev.push({ t: "heal", who: "f", n: got });
    }
  }
  if (foe.affix === "frenzied") foe.str += Math.round((1 + (r.act % ACTS)) * Math.pow(1.4, loopOf(r)));
  if (foe.affix === "warded") foe.guard += Math.round(5 * foe.scale * (1 + (r.act % ACTS)));
  if (foe.rule === "tithe" && r.gold > 0) {
    const n = Math.min(foe.phase === 2 ? 4 : 2, r.gold);
    r.gold -= n;
    foe.armor += n;
  }
  // At half HP a boss is enraged: new moves from its next turn, and a harsher passive.
  const rage = BOSS_RAGE[foe.id];
  if (gen(r) >= 3 && foe.rule && rage && !foe.phase && (low || foe.hp <= foe.max / 2)) {
    foe.phase = 2;
    foe.moves = rage;
    foe.move = 0;
    ev.push({ t: "rage" });
  }
  newTurn(r, ev);
}

function winFight(r: Run, ev: Ev[]): boolean {
  const f = r.fight!;
  const room = r.won ?? "fight";
  const boss = room === "boss";
  f.foe.hp = 0;
  r.kills++;
  r.score += Math.round(f.foe.max * (1 + 0.15 * r.peril) * (f.foe.affix ? 1.25 : 1)) + (boss ? 500 * (r.act + 1) : 0);
  ev.push({ t: "kill", boss });
  const a = r.act % ACTS;
  let gold = withRng(r, (g) => (boss ? 60 + a * 30 : room === "elite" ? 26 + a * 12 + g.int(0, 6) : 9 + a * 6 + g.int(0, 5)));
  if (f.foe.affix) gold = Math.round(gold * 1.5);
  // Stolen gold comes back first, so Piggy Bank counts it as held.
  const back = f.foe.loot ?? 0;
  if (has(r, "piggy")) gold += Math.min(6, Math.floor((r.gold + back) / 5));
  gold += back;
  r.gold += gold;
  ev.push({ t: "gold", n: gold });
  if (f.hurt === 0) r.flawless++;
  bountyWin(r, f, room, ev);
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

const charmPool = (r: Run, rare: boolean): string[] => CHARMS.filter((c) => !r.charms.includes(c.id) && (rare || !c.rare) && (c.gen ?? 0) <= gen(r)).map((c) => c.id);

export function pickCharm(r: Run, g: Rand, rare: boolean, not: string[] = []): string | null {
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

export function addSixth(r: Run): void {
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
  dealBounty(r);
}
