/**
 * Merge Isle's long game, as data and small pure helpers: harbor orders,
 * mastery stars and the weekly festival. Nothing here is ever paid for; it all
 * comes from playing. rules.ts wires these into merging, ticking and income.
 * This file imports no rules, so rules.ts can use it without a cycle.
 */
import type { Rand } from "../core/rng";
import { islandDef } from "./content";
import type { Fest, Game, Isle, Order } from "./state";

// ---- Harbor orders ----

/** Ships at the dock at once, seconds between ships, and the first ship's wait on a fresh island. */
export const ORDER_SLOTS = 3;
export const SHIP_GAP = 45;
export const SHIP_FIRST = 20;
/** Ships come once the island's best building reaches this level (a Cottage). */
export const ORDERS_FROM = 4;
/** An order pays this many seconds of the delivered building's income. */
export const ORDER_SECONDS = 900;
/** An unfilled ship sails off after this many seconds, so an order the island can no longer fill never blocks the dock. */
export const ORDER_WAIT = 600;

/**
 * A level a little under the island's best, so an order costs a real building but never the newest one.
 * Never below the lowest level Build or a crate still makes: an upgraded Builder can leave no way to make a Tent.
 */
export function orderLevel(i: Isle, r: Rand): number {
  const make = Math.min(1 + i.shop.builder, 1 + (islandDef(i.idx).crateUp ?? 0));
  const lo = Math.max(1, i.best - 3, make);
  const hi = Math.max(lo, i.best - 1);
  return r.int(lo, hi);
}

/** Orders close to the goal also pay Pearls, more on the farther islands. */
export function orderPearls(i: Isle, lv: number): number {
  return lv >= islandDef(i.idx).goal - 2 ? 1 + Math.floor(i.idx / 3) : 0;
}

export function newOrder(i: Isle, r: Rand): Order {
  const lv = orderLevel(i, r);
  return { lv, pearls: orderPearls(i, lv), t: ORDER_WAIT };
}

// ---- Mastery stars ----

/** Lifetime merges into one building level that earn its first, second and third star. */
export const STAR_AT = [10, 50, 250] as const;
/** All income rises this much for every star, and for every festival relic. */
export const STAR_BONUS = 0.02;
export const RELIC_BONUS = 0.1;

export function starsFor(merges: number): number {
  let n = 0;
  for (const t of STAR_AT) if (merges >= t) n++;
  return n;
}

export function totalStars(g: Pick<Game, "mastery">): number {
  let n = 0;
  for (const m of g.mastery ?? []) n += starsFor(m);
  return n;
}

/** The income the long game adds: stars and relics. Island Rush plays without them. */
export function longMult(g: Pick<Game, "mode" | "mastery" | "relics">): number {
  if (g.mode !== "run") return 1;
  return (1 + STAR_BONUS * totalStars(g)) * (1 + RELIC_BONUS * (g.relics ?? 0));
}

// ---- The weekly festival ----

export interface Tier {
  at: number;
  pearls?: number;
  /** Gift crates, each holding a building one level above what Build gives. */
  crates?: number;
  /** Seconds of the golden gull's double income. */
  gull?: number;
  relic?: number;
}

export const FEST_TIERS: readonly Tier[] = [
  { at: 90, pearls: 2 },
  { at: 270, crates: 2 },
  { at: 540, pearls: 3 },
  { at: 900, gull: 60 },
  { at: 1350, pearls: 5 },
  { at: 1950, crates: 3 },
  { at: 2700, pearls: 8 },
  { at: 3600, gull: 90 },
  { at: 4800, pearls: 12 },
  { at: 6300, relic: 1 },
];

const FEST_NAMES = ["Tide Festival", "Kite Week", "Lantern Fair", "Harvest Days", "Shell Market", "Star Regatta", "Coral Carnival"];

const DAY = 86_400_000;

/** The Monday (UTC) that starts the week of a wall-clock time, as YYYY-MM-DD. */
export function weekKey(ms: number): string {
  const d = new Date(ms);
  const back = (d.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - back)).toISOString().slice(0, 10);
}

function weekNo(key: string): number {
  return Math.round(Date.parse(`${key}T00:00:00Z`) / (7 * DAY));
}

export function festName(key: string): string {
  return FEST_NAMES[((weekNo(key) % FEST_NAMES.length) + FEST_NAMES.length) % FEST_NAMES.length]!;
}

/** This week's featured building: merging into it scores double. Cottage to Lighthouse. */
export function featured(key: string): number {
  return 4 + (((weekNo(key) % 7) + 7) % 7);
}

/** Milliseconds until the festival of week `key` ends. */
export function festLeft(key: string, ms: number): number {
  return Math.max(0, Date.parse(`${key}T00:00:00Z`) + 7 * DAY - ms);
}

/** This week's festival, started fresh when a new week began. Uses the game's own clock. */
export function festNow(g: Game): Fest {
  const week = weekKey(g.seen);
  if (!g.fest || g.fest.week !== week) g.fest = { week, pts: 0, got: 0 };
  return g.fest;
}

/** Festival points for one merge into level lv: one, five for the featured building, none for the crew's. */
export function mergePoints(week: string, lv: number, crew: boolean): number {
  if (crew) return 0;
  return lv === featured(week) ? 5 : 1;
}

/** Festival points for one shipped order. */
export const ORDER_POINTS = 20;

export function tierText(t: Tier): string {
  const parts: string[] = [];
  if (t.pearls) parts.push(`+${t.pearls} Pearls`);
  if (t.crates) parts.push(`${t.crates} gift crates`);
  if (t.gull) parts.push(`Golden gull for ${t.gull} s`);
  if (t.relic || !parts.length) parts.push(`${parts.length ? "a" : "A"} Golden Shell: +${Math.round(RELIC_BONUS * 100)}% income for good`);
  return parts.join(" and ");
}

// ---- Saves ----

const count = (n: unknown) => Number.isFinite(n) && (n as number) >= 0;

/** True when the long-game fields are absent (older saves) or well formed. */
export function validLong(g: Game): boolean {
  const i = g.isle;
  const f = g.fest;
  return (
    (g.mastery === undefined || (Array.isArray(g.mastery) && g.mastery.every(count))) &&
    (g.relics === undefined || (Number.isInteger(g.relics) && g.relics >= 0)) &&
    (g.gifts === undefined || (Number.isInteger(g.gifts) && g.gifts >= 0)) &&
    (f === undefined || (!!f && typeof f.week === "string" && count(f.pts) && Number.isInteger(f.got) && f.got >= 0 && f.got <= FEST_TIERS.length)) &&
    (i.orders === undefined || (Array.isArray(i.orders) && i.orders.every((o) => !!o && Number.isInteger(o.lv) && o.lv >= 1 && count(o.pearls) && (o.t === undefined || Number.isFinite(o.t))))) &&
    (i.shipT === undefined || Number.isFinite(i.shipT)) &&
    (i.delivered === undefined || count(i.delivered))
  );
}
