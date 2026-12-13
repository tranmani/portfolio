/**
 * The land of one island and the mechanics that make each island play its
 * own way: lava that cools into land, frozen buildings that thaw, dig spots,
 * a moving sun and merge chains. Pure state changes; rules.ts pays out the
 * coins and Pearls, so this file never imports it.
 */
import { Rand } from "../core/rng";
import { COLS, MAX_PLOTS, OPEN_ORDER, START_PLOTS, aBuilding, hasFeature, islandDef } from "./content";
import type { Fx, Game, Ice, Isle } from "./state";

/** Seconds after a merge in which the next one extends the chain, and the links that still raise the pay. */
export const CHAIN_GAP = 3;
export const CHAIN_MAX = 10;
/** Seconds of the new building's income each chain link pays, times the link number. */
export const CHAIN_PAY = 2;
/** Merges beside a frozen block that free its building. */
export const ICE_HP = 2;
/** Where the ice lies: the four corners of the starting land, in open order. */
const ICE_SLOTS = [8, 9, 10, 11];
/** Dig spots on the island at once, and seconds between new ones. */
export const DIG_MAX = 3;
export const DIG_GAP = 40;
/** Seconds of income a dig of coins pays. */
export const DIG_COINS = 45;
/** Sunlit plots, how much more they earn, and seconds before the sun moves. */
export const SUN_PLOTS = 2;
export const SUN_MULT = 5;
export const SUN_GAP = 60;
/** Merges beside the lava that cool one lava plot into land. */
export const COOL_MERGES = 3;

// ---- Land ----

/** Lava plots still hot on this island. */
export function lavaLeft(i: Isle): number {
  return Math.max(0, (islandDef(i.idx).fewer ?? 0) - (i.cooled ?? 0));
}

/** How many plots are open on this island. */
export function openCount(i: Isle): number {
  const fewer = lavaLeft(i);
  return Math.max(6, Math.min(MAX_PLOTS - fewer, START_PLOTS + 2 * i.shop.land - fewer));
}

export function isOpen(i: Isle, p: number): boolean {
  const n = openCount(i);
  for (let k = 0; k < n; k++) if (OPEN_ORDER[k] === p) return true;
  return false;
}

/** Lava plots: the next ones out from the open land. The one nearest the middle cools first. */
export function lavaPlots(i: Isle): number[] {
  const fewer = lavaLeft(i);
  if (!fewer) return [];
  const n = openCount(i);
  return OPEN_ORDER.slice(n, n + fewer);
}

export const iceAt = (i: Isle, p: number): Ice | undefined => i.ice?.find((c) => c.p === p);

/** The first empty open plot, nearest the middle, or -1. Frozen plots are not empty. */
export function emptyPlot(i: Isle): number {
  const n = openCount(i);
  for (let k = 0; k < n; k++) {
    const p = OPEN_ORDER[k]!;
    if (!i.plots[p] && !iceAt(i, p)) return p;
  }
  return -1;
}

/** The plots left, right, above and below p. */
export function neighbours(p: number): number[] {
  const c = p % COLS;
  const out: number[] = [];
  if (c > 0) out.push(p - 1);
  if (c < COLS - 1) out.push(p + 1);
  if (p - COLS >= 0) out.push(p - COLS);
  if (p + COLS < MAX_PLOTS) out.push(p + COLS);
  return out;
}

// ---- Arrival ----

/** The frozen buildings an island with ice starts with: bigger ones the higher its goal. */
export function newIce(i: Isle): Ice[] | undefined {
  if (!hasFeature(i.idx, "ice")) return undefined;
  const goal = islandDef(i.idx).goal;
  const n = openCount(i);
  return ICE_SLOTS.filter((k) => k < n).map((k, j) => ({ p: OPEN_ORDER[k]!, lv: Math.max(2, goal - 8 + j), hp: ICE_HP }));
}

// ---- Merges ----

/** Extends or starts the merge chain on an island with chains. Returns the links, 0 for none. */
export function chainLink(i: Isle, crew: boolean): number {
  if (crew || !hasFeature(i.idx, "chain")) return 0;
  i.chain = (i.chainT ?? 0) > 0 ? (i.chain ?? 0) + 1 : 1;
  i.chainT = CHAIN_GAP;
  return i.chain;
}

/** Cracks the ice beside plot b. Returns the buildings set free, already on their plots. */
export function thawBeside(i: Isle, b: number, out: Fx[]): Ice[] {
  if (!i.ice?.length) return [];
  const near = neighbours(b);
  const freed: Ice[] = [];
  for (const c of i.ice) {
    if (!near.includes(c.p)) continue;
    c.hp--;
    if (c.hp > 0) out.push({ k: "crack", at: c.p, hp: c.hp });
    else freed.push(c);
  }
  if (freed.length) i.ice = i.ice.filter((c) => c.hp > 0);
  for (const c of freed) {
    i.plots[c.p] = c.lv;
    out.push({ k: "thaw", at: c.p, lv: c.lv });
  }
  return freed;
}

/** A merge beside the lava warms toward cooling; every few, the lava plot nearest the middle turns to land. */
export function coolBeside(i: Isle, b: number, out: Fx[]): void {
  const lava = lavaPlots(i);
  if (!lava.length || !neighbours(b).some((q) => lava.includes(q))) return;
  i.heat = (i.heat ?? 0) + 1;
  if (i.heat < COOL_MERGES) return;
  i.heat = 0;
  i.cooled = (i.cooled ?? 0) + 1;
  out.push({ k: "cool", at: lava[0]! });
}

/** Takes the dig spot on plot b, if there is one. */
export function takeDig(i: Isle, b: number): boolean {
  const k = i.digs?.indexOf(b) ?? -1;
  if (k < 0) return false;
  i.digs!.splice(k, 1);
  return true;
}

/** Income multiplier for the building on plot p: the sun's, where it shines. */
export function sunMult(i: Isle, p: number): number {
  return i.sun?.includes(p) ? SUN_MULT : 1;
}

// ---- Time ----

/** Open plots a spot may land on: not frozen and not in the list to avoid. */
function freePlots(i: Isle, avoid: readonly number[]): number[] {
  const out: number[] = [];
  const n = openCount(i);
  for (let k = 0; k < n; k++) {
    const p = OPEN_ORDER[k]!;
    if (!iceAt(i, p) && !avoid.includes(p)) out.push(p);
  }
  return out;
}

/** Runs the island's clocks: the chain fades, dig spots appear and the sun moves. */
export function tickIsle(g: Game, dt: number, out: Fx[]): void {
  const i = g.isle;
  if (i.chainT) i.chainT = Math.max(0, i.chainT - dt);
  // A save from before frozen buildings freezes the ones whose plots are still empty.
  if (i.ice === undefined && hasFeature(i.idx, "ice")) {
    i.ice = (newIce(i) ?? []).filter((c) => !i.plots[c.p]);
    out.push({ k: "marks" });
  }
  const dig = hasFeature(i.idx, "dig");
  const sun = hasFeature(i.idx, "sun");
  if (!dig && !sun) return;
  const r = new Rand(g.rng);
  if (dig) {
    // A new island, or a save from before digs, starts with a full set of spots.
    if (!i.digs) {
      i.digs = [];
      i.digT = DIG_GAP;
      for (let k = 0; k < DIG_MAX; k++) addDig(i, r);
      out.push({ k: "marks" });
    } else if (i.digs.length < DIG_MAX) {
      i.digT = (i.digT ?? DIG_GAP) - dt;
      if (i.digT <= 0) {
        i.digT = DIG_GAP;
        const p = addDig(i, r);
        if (p >= 0) out.push({ k: "marks", dig: p });
      }
    }
  }
  if (sun) {
    i.sunT = (i.sunT ?? 0) - dt;
    if (!i.sun || i.sunT <= 0) {
      const had = !!i.sun;
      i.sunT = SUN_GAP;
      // The sun moves to plots it was not on, so a move is always a move.
      const from = freePlots(i, i.sun ?? []);
      const next: number[] = [];
      while (next.length < SUN_PLOTS && from.length) next.push(from.splice(Math.floor(r.next() * from.length), 1)[0]!);
      i.sun = next;
      out.push(had ? { k: "sun" } : { k: "marks" });
    }
  }
  g.rng = r.s;
}

/** Marks a new dig spot. Returns its plot, or -1 when no plot is free. */
function addDig(i: Isle, r: Rand): number {
  const from = freePlots(i, i.digs!);
  if (!from.length) return -1;
  const p = r.pick(from);
  i.digs!.push(p);
  return p;
}

/** What a plot holds for the player to know (ice, a dig spot, sunlight, lava), or "" for nothing. */
export function plotNote(i: Isle, p: number): string {
  const c = iceAt(i, p);
  if (c) {
    const name = aBuilding(c.lv);
    return `${name[0]!.toUpperCase()}${name.slice(1)} frozen in ice. Merge on a plot beside it ${c.hp > 1 ? `${c.hp} times` : "once more"} to set it free.`;
  }
  const out: string[] = [];
  if (i.digs?.includes(p)) out.push("A dig spot. Move a building here, then merge onto it to dig up treasure.");
  if (i.sun?.includes(p)) out.push(`A sunlit plot: the building here earns ${SUN_MULT} times as much.`);
  const k = lavaPlots(i).indexOf(p);
  if (k >= 0) {
    // Merges beside any lava count together, and the lava cools one tile at a time in a fixed order.
    const left = COOL_MERGES - (i.heat ?? 0);
    const merges = left > 1 ? `${left} more merges` : "One more merge";
    out.push(k === 0 ? `Lava. ${merges} beside any lava will cool this tile into land.` : `Lava. Merges beside any lava cool it one tile at a time; ${k} other ${k > 1 ? "tiles cool" : "tile cools"} first.`);
  }
  return out.join(" ");
}

// ---- Saves ----

const plotOk = (p: unknown): boolean => Number.isInteger(p) && (p as number) >= 0 && (p as number) < MAX_PLOTS;
const numOk = (n: unknown): boolean => n === undefined || (typeof n === "number" && Number.isFinite(n) && n >= 0);

/** True when the island mechanics in a save are missing or well formed. Saves from before them have none. */
export function validMechanics(i: Isle): boolean {
  const ice = i.ice as unknown;
  const digs = i.digs as unknown;
  const sun = i.sun as unknown;
  return (
    (ice === undefined || (Array.isArray(ice) && ice.every((c: Ice) => !!c && plotOk(c.p) && Number.isInteger(c.lv) && c.lv > 0 && Number.isInteger(c.hp) && c.hp > 0 && !i.plots[c.p]))) &&
    (digs === undefined || (Array.isArray(digs) && digs.every(plotOk))) &&
    (sun === undefined || (Array.isArray(sun) && sun.every(plotOk))) &&
    [i.digT, i.sunT, i.chain, i.chainT, i.cooled, i.heat].every(numOk) &&
    (i.cooled === undefined || Number.isInteger(i.cooled))
  );
}
