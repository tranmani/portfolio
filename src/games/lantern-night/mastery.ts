import type { KeeperId, Levels, Stats } from "./content";
import type { FlameId } from "./flames";

/**
 * Keeper mastery: each keeper levels from 1 to 30 on mastery XP, which every
 * run of that keeper earns from its score. Every level pays gold, levels 10,
 * 20 and 30 add a small stat to that keeper only, levels 5, 15 and 25 open a
 * flame colour, and level 30 frames the keeper's portrait in gold. Mastering
 * one keeper takes about 50 to 80 runs, so the five take months.
 *
 * The stat travels with the run in its Levels map (w.shop) under MASTERY_KEY,
 * as the workshop does, so the Daily and the Weekly, which start with {}, leave
 * it at home.
 */

export const MASTERY_MAX = 30;
/** The Levels key a run carries its keeper's mastery tier (0 to 3) under. */
export const MASTERY_KEY = "mastery";
/** The levels that add a tier of the keeper's mastery stat. */
export const TIER_LEVELS = [10, 20, 30] as const;
/** The levels that open a flame colour, and which. */
export const FLAME_LEVELS: readonly (readonly [number, FlameId])[] = [
  [5, "rose"],
  [15, "moon"],
  [25, "jade"],
];

/**
 * XP a run earns: half its score's gold, at least 10 and at most 300. A run under a minute
 * earns none. A won Night 1 at difficulty 0 pays about 135, a win from difficulty 3 up the
 * full 300, a loss at eight minutes 40 to 150 (bot probe, rules generation 9).
 */
export const XP_MIN = 10;
export const XP_MAX = 300;
export const XP_MIN_SECONDS = 60;

export function runXp(scoreGold: number, seconds: number): number {
  if (seconds < XP_MIN_SECONDS) return 0;
  return Math.max(XP_MIN, Math.min(XP_MAX, Math.floor(scoreGold / 2)));
}

/** XP from a level to the next (levels 1 to 29). */
export function xpToNext(level: number): number {
  return 40 + 25 * level;
}

/** XP from level 1 to a level. */
export function xpFor(level: number): number {
  let n = 0;
  for (let l = 1; l < Math.min(level, MASTERY_MAX); l++) n += xpToNext(l);
  return n;
}

export const XP_TOTAL = xpFor(MASTERY_MAX);

export interface Progress {
  level: number;
  /** XP into the current level, and the XP that level needs; both 0 at the top. */
  into: number;
  need: number;
}

export function progressOf(xp: number): Progress {
  let level = 1;
  let left = Math.max(0, Math.min(XP_TOTAL, Math.floor(xp)));
  while (level < MASTERY_MAX && left >= xpToNext(level)) {
    left -= xpToNext(level);
    level++;
  }
  return level >= MASTERY_MAX ? { level, into: 0, need: 0 } : { level, into: left, need: xpToNext(level) };
}

/** Gold reaching a level pays: 25, or 100 on every fifth level. */
export function levelGold(level: number): number {
  return level % 5 === 0 ? 100 : 25;
}

/** The mastery stat tier a level gives, 0 to 3. */
export function tierOf(level: number): number {
  return TIER_LEVELS.filter((l) => level >= l).length;
}

/** Each keeper's mastery stat, per tier. Each tier is about one workshop rank, so all three stay small. */
export const MASTERY_PERK: Record<KeeperId, { text: string; apply: (s: Stats, tier: number) => void }> = {
  wren: { text: "+4% Area", apply: (s, t) => void (s.area += 0.04 * t) },
  oren: { text: "+2% Crit Chance", apply: (s, t) => void (s.crit += 0.02 * t) },
  bram: { text: "+10 Max HP", apply: (s, t) => void (s.maxHp += 10 * t) },
  ivy: { text: "+0.15 HP/s Regen", apply: (s, t) => void (s.regen += 0.15 * t) },
  sable: { text: "+3% Move Speed", apply: (s, t) => void (s.speed += 0.03 * t) },
};

/** Adds the keeper's mastery stat a run carries. */
export function masteryStats(keeper: KeeperId, l: Levels, s: Stats): void {
  const tier = Math.max(0, Math.min(TIER_LEVELS.length, Math.floor(l[MASTERY_KEY] ?? 0)));
  if (tier) MASTERY_PERK[keeper].apply(s, tier);
}

/** The flame colours a keeper's level has opened. */
export function flamesAt(level: number): FlameId[] {
  return FLAME_LEVELS.filter(([l]) => level >= l).map(([, f]) => f);
}

/** What one run's XP did for its keeper. */
export interface MasteryGain {
  keeper: KeeperId;
  xp: number;
  from: number;
  to: number;
  gold: number;
  /** Stat tiers reached, flame colours opened, and whether the gold frame came. */
  tiers: number[];
  flames: FlameId[];
  frame: boolean;
}

/** Adds a run's XP to its keeper and says what the new levels pay. The caller banks the gold. */
export function gainMastery(mxp: Partial<Record<KeeperId, number>>, keeper: KeeperId, xp: number): MasteryGain {
  const before = mxp[keeper] ?? 0;
  const after = Math.min(XP_TOTAL, before + Math.max(0, Math.floor(xp)));
  mxp[keeper] = after;
  const from = progressOf(before).level;
  const to = progressOf(after).level;
  let gold = 0;
  for (let l = from + 1; l <= to; l++) gold += levelGold(l);
  const reached = (l: number) => l > from && l <= to;
  return {
    keeper,
    xp: after - before,
    from,
    to,
    gold,
    tiers: TIER_LEVELS.filter(reached).map((l) => tierOf(l)),
    flames: FLAME_LEVELS.filter(([l]) => reached(l)).map(([, f]) => f),
    frame: reached(MASTERY_MAX),
  };
}

/** Well-formed XP only: whole, at least 0, at most what level 30 needs. */
export function cleanXp(v: unknown, ids: readonly KeeperId[]): Partial<Record<KeeperId, number>> {
  const out: Partial<Record<KeeperId, number>> = {};
  if (!v || typeof v !== "object" || Array.isArray(v)) return out;
  const o = v as Record<string, unknown>;
  for (const id of ids) {
    const n = o[id];
    if (typeof n === "number" && Number.isFinite(n) && n > 0) out[id] = Math.min(XP_TOTAL, Math.floor(n));
  }
  return out;
}
