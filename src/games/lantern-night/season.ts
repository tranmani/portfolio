import { todayKey } from "../core/rng";
import { flameById, type FlameId } from "./flames";
import type { Meta } from "./meta";

/**
 * Seasons (gap plan L5): a free 30-tier track for every calendar month, in
 * UTC. Points come from runs, wins, the Weekly and finished tasks, and every
 * tier pays the moment it is reached, so a season that ends keeps everything
 * it paid and owes nothing. There is no paid track.
 */
export const TIERS = 30;
export const TIER_POINTS = 80;
/** Run points: 3 a minute played, up to 60 a run; a Weekly run counts double. */
export const PTS_PER_MIN = 3;
export const RUN_PTS_MAX = 60;
export const WIN_PTS = 15;
export const TASK_PTS = 15;
/** Every fifth tier pays shards; the fifteenth also opens the month's flame, the thirtieth gives the season title. */
export const SHARD_TIER = 5;
export const TIER_SHARDS = 8;
export const TITLE_SHARDS = 15;
export const FLAME_TIER = 15;
/** Shards in place of a month's flame that is already open. */
export const KNOWN_FLAME_SHARDS = 10;
/** The month's flame: January's is the Ember flame, and the six repeat every half year. */
export const SEASON_FLAMES: readonly FlameId[] = ["ember", "tide", "bloom", "storm", "moss", "crimson"];

/** The season as stored in the depth record: its month ("YYYY-MM", "" for none) and the points earned in it. */
export interface Season {
  key: string;
  pts: number;
  /** True when this season's flame tier opened the month's flame (it paid shards instead when the flame was already open). */
  fl?: boolean;
}

export interface TierPay {
  tier: number;
  gold: number;
  shards: number;
  flame?: FlameId;
  title?: boolean;
}

export const seasonKey = (day = todayKey()): string => day.slice(0, 7);

export const monthFlame = (key: string): FlameId => SEASON_FLAMES[(Number(key.slice(5, 7)) - 1) % SEASON_FLAMES.length];

/** "December 2026" for "2026-12". */
export function seasonName(key: string): string {
  const d = new Date(`${key}-01T00:00:00Z`);
  return d.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}

/** Whole days left in the season, counting today. */
export function daysLeft(day = todayKey()): number {
  const d = new Date(`${day}T00:00:00Z`);
  const end = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
  return Math.round((end - d.getTime()) / 86400000);
}

export const tierOf = (pts: number): number => Math.min(TIERS, Math.floor(pts / TIER_POINTS));

/** What a tier pays. known: the flames already open, so the month's flame turns into shards when it is one. */
export function tierPay(tier: number, key: string, known: readonly string[] = []): TierPay {
  if (tier === TIERS) return { tier, gold: 0, shards: TITLE_SHARDS, title: true };
  if (tier === FLAME_TIER) {
    const flame = monthFlame(key);
    return known.includes(flame) ? { tier, gold: 0, shards: TIER_SHARDS + KNOWN_FLAME_SHARDS } : { tier, gold: 0, shards: TIER_SHARDS, flame };
  }
  if (tier % SHARD_TIER === 0) return { tier, gold: 0, shards: TIER_SHARDS };
  return { tier, gold: 100 + 5 * tier, shards: 0 };
}

/** The points one finished run gives. */
export function runPoints(seconds: number, weekly: boolean, won: boolean, tasks: number): number {
  const run = Math.min(RUN_PTS_MAX, PTS_PER_MIN * Math.floor(seconds / 60)) * (weekly ? 2 : 1);
  return run + (won ? WIN_PTS : 0) + tasks * TASK_PTS;
}

export interface SeasonGain {
  key: string;
  pts: number;
  total: number;
  paid: TierPay[];
}

/**
 * Adds a run's points to this month's season and pays every tier reached.
 * Changes memory only. A new month starts a fresh track; a stored month later
 * than today (the clock was turned back) keeps taking the points, so turning
 * the clock never restarts a track. Null when the run gave no points.
 */
export function gainSeason(meta: Pick<Meta, "embers" | "depth">, pts: number, day = todayKey()): SeasonGain | null {
  if (pts <= 0) return null;
  const d = meta.depth;
  const now = seasonKey(day);
  const s = d.season.key >= now ? d.season : { key: now, pts: 0 };
  const from = tierOf(s.pts);
  d.season = { ...s, pts: s.pts + pts };
  const paid: TierPay[] = [];
  for (let t = from + 1; t <= tierOf(d.season.pts); t++) {
    const p = tierPay(t, s.key, d.sflames);
    meta.embers += p.gold;
    d.shards += p.shards;
    if (p.flame) {
      d.sflames = [...d.sflames, p.flame];
      d.season.fl = true;
    }
    if (p.title) d.titles = [...d.titles, s.key];
    paid.push(p);
  }
  return { key: s.key, pts, total: d.season.pts, paid };
}

export const seasonGold = (g: SeasonGain | null): number => (g ? g.paid.reduce((a, p) => a + p.gold, 0) : 0);

/** The results line for a run's season points; saved false when storage was full and they were taken back. */
export function seasonFact(g: SeasonGain | null, saved: boolean): [string, string] | null {
  if (!g) return null;
  const name = seasonName(g.key);
  if (!saved) return ["Season", `${g.pts} points earned but not saved: your browser storage is full. Free some space so the next run's points are kept.`];
  const t = tierOf(g.total);
  const pay = (p: TierPay) => [p.gold ? `${p.gold} gold` : "", p.shards ? `${p.shards} shards` : "", p.flame ? `the ${flameById(p.flame)!.name}` : "", p.title ? "the season title" : ""].filter(Boolean).join(" and ");
  if (g.paid.length) {
    const tiers = g.paid.length === 1 ? `tier ${g.paid[0].tier}` : `tiers ${g.paid[0].tier} to ${t}`;
    return ["Season", `+${g.pts} points. ${name} ${tiers} reached: ${g.paid.map(pay).join(", ")}.`];
  }
  if (t >= TIERS) return ["Season", `+${g.pts} points. Every tier of ${name} is done.`];
  return ["Season", `+${g.pts} points. ${name}: tier ${t} of ${TIERS}, ${TIER_POINTS * (t + 1) - g.total} points to tier ${t + 1}.`];
}
