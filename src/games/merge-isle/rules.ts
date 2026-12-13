/**
 * Merge Isle's rules and economy. Pure functions over the saved Game, with
 * effects queued in `fx` for the view and the sounds. Nothing here touches
 * the DOM, so tests and the balance bot run the same code as the game.
 */
import { Rand } from "../core/rng";
import { MAX_PLOTS, NAMED, OPEN_ORDER, PERKS, SHOP, START_PLOTS, crateGap, crewGap, islandDef, perkDef, shopDef, startCoins, type PerkId, type ShopId } from "./content";
import { noPerks, noShop, type Fx, type Game, type Isle } from "./state";

/** Effects for the view since it last looked. */
export const fx: Fx[] = [];

/** Seconds of play the gull's double income lasts, and how long it stays to be caught. */
export const BOOST_SECONDS = 30;
export const GULL_STAYS = 9;
/** Crates that wait while every plot is full. */
export const MAX_QUEUE = 4;
/** Share of income earned while away. */
export const AWAY_SHARE = 0.5;

export function newIsle(g: Pick<Game, "perks" | "mode">, idx: number): Isle {
  return {
    idx,
    plots: Array.from({ length: MAX_PLOTS }, () => 0),
    coins: g.mode === "run" ? startCoins(g.perks.start) : 0,
    earned: 0,
    builds: 0,
    shop: noShop(),
    crateT: 4,
    queue: [],
    best: 0,
    boost: 0,
    gullT: 40,
    gull: 0,
    crewT: 0,
    time: 0,
  };
}

export function newGame(mode: "run" | "daily", seed: number, now = Date.now()): Game {
  const perks = noPerks();
  const g: Game = { v: 1, mode, seed, rng: seed >>> 0, isle: newIsle({ perks, mode }, 0), pearls: 0, fame: 0, perks, found: 0, sails: 0, seen: now };
  // The daily rush starts on one of the six islands, the same one for everyone that day.
  if (mode === "daily") g.isle = newIsle(g, seed % 6);
  // Two Tents to merge right away, so the first touch teaches the game.
  g.isle.plots[OPEN_ORDER[0]!] = 1;
  g.isle.plots[OPEN_ORDER[1]!] = 1;
  g.isle.best = 1;
  g.found = 1;
  return g;
}

function rand(g: Game): Rand {
  return new Rand(g.rng);
}

// ---- Plots ----

/** How many plots are open on this island. */
export function openCount(i: Isle): number {
  const fewer = islandDef(i.idx).fewer ?? 0;
  return Math.max(6, Math.min(MAX_PLOTS - fewer, START_PLOTS + 2 * i.shop.land - fewer));
}

export function isOpen(i: Isle, p: number): boolean {
  const n = openCount(i);
  for (let k = 0; k < n; k++) if (OPEN_ORDER[k] === p) return true;
  return false;
}

/** Lava plots on an island with fewer plots: the next ones out from the open land. */
export function lavaPlots(i: Isle): number[] {
  const fewer = islandDef(i.idx).fewer ?? 0;
  if (!fewer) return [];
  const n = openCount(i);
  return OPEN_ORDER.slice(n, n + fewer);
}

/** The first empty open plot, nearest the middle, or -1. */
export function emptyPlot(i: Isle): number {
  const n = openCount(i);
  for (let k = 0; k < n; k++) {
    const p = OPEN_ORDER[k]!;
    if (!i.plots[p]) return p;
  }
  return -1;
}

// ---- Income ----

export function levelIncome(lv: number): number {
  return lv > 0 ? 2.5 ** (lv - 1) : 0;
}

/** Everything that multiplies income except the gull. */
export function incomeMult(g: Game): number {
  return 1.35 ** g.isle.shop.tools * (1 + 0.5 * g.perks.gold) * (islandDef(g.isle.idx).income ?? 1);
}

export function boostMult(i: Isle): number {
  return i.boost > 0 ? 2 : 1;
}

/** Coins a second from one plot, gull included. */
export function plotIncome(g: Game, p: number): number {
  return levelIncome(g.isle.plots[p] ?? 0) * incomeMult(g) * boostMult(g.isle);
}

export function income(g: Game, withBoost = true): number {
  let sum = 0;
  for (const lv of g.isle.plots) sum += levelIncome(lv);
  return sum * incomeMult(g) * (withBoost ? boostMult(g.isle) : 1);
}

function earn(g: Game, n: number): void {
  g.isle.coins += n;
  g.isle.earned += n;
}

// ---- Buying ----

export function buildLevel(i: Isle): number {
  return 1 + i.shop.builder;
}

export function buildCost(i: Isle): number {
  return Math.ceil(6 * 1.12 ** i.builds * 1.6 ** i.shop.builder);
}

export function canBuild(g: Game): boolean {
  return g.isle.coins >= buildCost(g.isle) && emptyPlot(g.isle) >= 0;
}

/** Buys a building on the empty plot nearest the middle. Returns the plot, or -1. */
export function build(g: Game): number {
  const i = g.isle;
  const p = emptyPlot(i);
  const c = buildCost(i);
  if (p < 0 || i.coins < c) return -1;
  i.coins -= c;
  i.builds++;
  put(g, p, buildLevel(i), "build");
  return p;
}

export function shopMax(g: Game, id: ShopId): number {
  return shopDef(id).max(g.isle.idx, g.perks.quick);
}

export function shopCost(g: Game, id: ShopId): number {
  return Math.ceil(shopDef(id).cost(g.isle.shop[id]) * 0.9 ** g.perks.merchant);
}

export function canShop(g: Game, id: ShopId): boolean {
  return g.isle.shop[id] < shopMax(g, id) && g.isle.coins >= shopCost(g, id);
}

export function buyShop(g: Game, id: ShopId): boolean {
  if (!canShop(g, id)) return false;
  g.isle.coins -= shopCost(g, id);
  g.isle.shop[id]++;
  // A crew hired now gets to work at once.
  if (id === "crew") g.isle.crewT = Math.min(g.isle.crewT || 2, 2);
  // New land takes crates that were waiting.
  if (id === "land") drainQueue(g);
  return true;
}

export function perkCost(g: Game, id: PerkId): number {
  return perkDef(id).cost(g.perks[id]);
}

export function canPerk(g: Game, id: PerkId): boolean {
  return g.mode === "run" && g.perks[id] < perkDef(id).max && g.pearls >= perkCost(g, id);
}

export function buyPerk(g: Game, id: PerkId): boolean {
  if (!canPerk(g, id)) return false;
  g.pearls -= perkCost(g, id);
  g.perks[id]++;
  return true;
}

export const perkIds = (): PerkId[] => PERKS.map((p) => p.id);

// ---- Placing and merging ----

function put(g: Game, p: number, lv: number, how: "crate" | "build"): void {
  g.isle.plots[p] = lv;
  fx.push({ k: "spawn", at: p, lv, how });
  reached(g, lv);
}

function reached(g: Game, lv: number): void {
  const i = g.isle;
  const goal = islandDef(i.idx).goal;
  if (lv > g.found) {
    g.found = lv;
    fx.push({ k: "new", lv });
  }
  if (lv > i.best) {
    if (g.mode === "run" && i.best < goal && lv >= goal) fx.push({ k: "goal" });
    i.best = lv;
  }
}

export function canMerge(g: Game, a: number, b: number): boolean {
  const pl = g.isle.plots;
  return a !== b && isOpen(g.isle, a) && isOpen(g.isle, b) && pl[a]! > 0 && pl[a] === pl[b];
}

/** Merges the building on plot a into the matching one on plot b. */
export function merge(g: Game, a: number, b: number): boolean {
  if (!canMerge(g, a, b)) return false;
  const i = g.isle;
  const lv = i.plots[b]! + 1;
  i.plots[a] = 0;
  i.plots[b] = lv;
  fx.push({ k: "merge", at: b, from: a, lv });
  const pay = islandDef(i.idx).mergePay;
  if (pay) {
    const n = levelIncome(lv) * incomeMult(g) * boostMult(i) * pay;
    earn(g, n);
    fx.push({ k: "coins", at: b, n });
  }
  reached(g, lv);
  drainQueue(g);
  return true;
}

/** Moves a building to an empty plot, or swaps two different buildings. */
export function move(g: Game, a: number, b: number): boolean {
  const i = g.isle;
  if (a === b || !isOpen(i, a) || !isOpen(i, b) || !i.plots[a]) return false;
  if (i.plots[a] === i.plots[b]) return merge(g, a, b);
  [i.plots[a], i.plots[b]] = [i.plots[b]!, i.plots[a]!];
  fx.push({ k: "move", at: b, from: a });
  if (i.plots[a]) fx.push({ k: "move", at: a, from: b });
  return true;
}

/** A pair to merge, lowest level first, or null. */
export function findPair(i: Isle): [number, number] | null {
  const seen = new Map<number, number>();
  let bestPair: [number, number] | null = null;
  let bestLv = Infinity;
  const n = openCount(i);
  for (let k = 0; k < n; k++) {
    const p = OPEN_ORDER[k]!;
    const lv = i.plots[p]!;
    if (!lv) continue;
    const q = seen.get(lv);
    if (q === undefined) seen.set(lv, p);
    else if (lv < bestLv) {
      bestLv = lv;
      // Merge outward into the plot nearer the middle.
      bestPair = [p, q];
    }
  }
  return bestPair;
}

/** Seconds of a building's income one tap pays. */
export const TAP_SECONDS = 0.3;

/** A tap on a building pays out some of its income at once. */
export function tap(g: Game, p: number): number {
  const lv = g.isle.plots[p] ?? 0;
  if (!lv) return 0;
  const n = plotIncome(g, p) * TAP_SECONDS * (islandDef(g.isle.idx).tapPay ?? 1);
  earn(g, n);
  fx.push({ k: "coins", at: p, n });
  return n;
}

export function catchGull(g: Game): boolean {
  const i = g.isle;
  if (i.gull <= 0) return false;
  i.gull = 0;
  i.boost = BOOST_SECONDS;
  fx.push({ k: "gull" });
  return true;
}

function crateLevel(g: Game): number {
  const r = rand(g);
  const up = islandDef(g.isle.idx).crateUp ?? 0;
  const lucky = r.chance(g.perks.lucky * 0.06) ? 1 : 0;
  g.rng = r.s;
  return 1 + up + lucky;
}

function drainQueue(g: Game): void {
  const i = g.isle;
  while (i.queue.length) {
    const p = emptyPlot(i);
    if (p < 0) return;
    put(g, p, i.queue.shift()!, "crate");
  }
}

export function crateEvery(g: Game): number {
  return crateGap(g.isle.shop.harbor, g.perks.quick, islandDef(g.isle.idx).crate ?? 1);
}

// ---- Time ----

/** Advances the game by dt seconds of play. */
export function tick(g: Game, dt: number): void {
  const i = g.isle;
  i.time += dt;
  earn(g, income(g) * dt);
  if (i.boost > 0) i.boost = Math.max(0, i.boost - dt);
  i.crateT -= dt;
  while (i.crateT <= 0) {
    i.crateT += crateEvery(g);
    const lv = crateLevel(g);
    const p = emptyPlot(i);
    if (p >= 0) put(g, p, lv, "crate");
    else if (i.queue.length < MAX_QUEUE) {
      i.queue.push(lv);
      fx.push({ k: "full" });
    }
  }
  if (i.shop.crew > 0) {
    i.crewT -= dt;
    if (i.crewT <= 0) {
      i.crewT = crewGap(i.shop.crew);
      const pair = findPair(i);
      if (pair) merge(g, pair[0], pair[1]);
    }
  }
  if (i.gull > 0) i.gull = Math.max(0, i.gull - dt);
  else {
    i.gullT -= dt;
    if (i.gullT <= 0) {
      const r = rand(g);
      i.gullT = r.range(55, 95);
      g.rng = r.s;
      i.gull = GULL_STAYS;
      fx.push({ k: "gullIn" });
    }
  }
}

/** How long earnings while away may run, in seconds. */
export function awayCap(g: Game): number {
  return (2 + 2 * g.perks.nap) * 3600;
}

/** Pays half the income for the time away, up to the cap. Returns coins and seconds counted. */
export function settleAway(g: Game, now = Date.now()): { coins: number; seconds: number } {
  const away = Math.max(0, (now - g.seen) / 1000);
  g.seen = now;
  // Gaps of a few seconds are the game's own save rhythm; any longer absence pays, however short.
  if (g.mode !== "run" || away < 5) return { coins: 0, seconds: 0 };
  const seconds = Math.min(away, awayCap(g));
  const coins = income(g, false) * seconds * AWAY_SHARE;
  earn(g, coins);
  return { coins, seconds };
}

// ---- Sailing on ----

export function goalMet(g: Game): boolean {
  return g.isle.best >= islandDef(g.isle.idx).goal;
}

/** Pearls a sail would pay now: more for every coin earned, so staying longer pays. */
export function sailPearls(g: Game): number {
  if (!goalMet(g)) return 0;
  return Math.max(3, Math.floor(Math.cbrt(g.isle.earned / 1e4)));
}

/** Leaves for the next island with the Pearls. Returns the Pearls paid. */
export function sail(g: Game): number {
  if (g.mode !== "run" || !goalMet(g)) return 0;
  const n = sailPearls(g);
  g.pearls += n;
  g.fame += n;
  g.sails++;
  g.isle = newIsle(g, g.isle.idx + 1);
  const i = g.isle;
  i.plots[OPEN_ORDER[0]!] = 1;
  i.plots[OPEN_ORDER[1]!] = 1;
  i.best = 1;
  return n;
}

/** True for levels past the named ladder. */
export const isWonder = (lv: number): boolean => lv > NAMED;

/** True when x looks like a saved game this version can load. */
export function validGame(x: unknown): x is Game {
  const s = x as Game | null;
  const i = s?.isle;
  return (
    !!s &&
    s.v === 1 &&
    (s.mode === "run" || s.mode === "daily") &&
    !!i &&
    Array.isArray(i.plots) &&
    i.plots.length === MAX_PLOTS &&
    i.plots.every((n) => Number.isInteger(n) && n >= 0) &&
    Number.isFinite(i.coins) &&
    Number.isFinite(i.earned) &&
    Array.isArray(i.queue) &&
    !!i.shop &&
    SHOP.every((d) => Number.isInteger(i.shop[d.id])) &&
    !!s.perks &&
    Number.isFinite(s.pearls) &&
    Number.isFinite(s.fame) &&
    Number.isFinite(s.seen)
  );
}
