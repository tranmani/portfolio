import type { Levels } from "./content";

/**
 * Trinkets (phase 7): small keepsakes worn into a run, up to three at once.
 * Each has its own rule and three ranks. They are won through achievements
 * and Night wins, never by chance, and ranks 2 and 3 cost gold. The Daily
 * ignores them, like the workshop.
 *
 * A run carries its worn trinkets in its Levels map as "t:<id>" = rank
 * (loadout.ts), so a saved run keeps the trinkets it began with.
 */

export type TrinketId = "thimble" | "lodestone" | "bead" | "purse" | "ink" | "locket" | "bell" | "chart" | "stub" | "hook" | "sunpin" | "map";

/** How a trinket is won: an achievement id, a Night won, or owned from the start. */
export type Unlock = { feat: string } | { night: number } | null;

export interface Trinket {
  id: TrinketId;
  name: string;
  /** The rule at a rank (1 to 3). */
  text: (r: number) => string;
  unlock: Unlock;
}

export const TRINKET_MAX = 3;
/** Trinkets worn at once, once every slot is open. */
export const SLOTS_MAX = 3;

/** Numbers per rank, index 0 unused so a rank reads straight in. */
const by = (r: number, xs: readonly number[]) => xs[Math.max(0, Math.min(TRINKET_MAX, r))] ?? 0;

export const THIMBLE = [0, 1, 2, 3] as const;
export const LODESTONE = [0, 10, 20, 30] as const;
export const BEAD = [0, 10, 20, 30] as const;
export const PURSE = [0, 0.2, 0.4, 0.6] as const;
export const INK = [0, 1, 2, 3] as const;
export const LOCKET = [0, 0.15, 0.25, 0.35] as const;
/** Below this share of max HP the Iron Locket softens hits. */
export const LOCKET_AT = 0.3;
export const BELL = [0, 6, 10, 14] as const;
export const CHART = [0, 0.1, 0.2, 0.3] as const;
export const STUB = [0, 0.15, 0.25, 0.35] as const;
export const HOOK = [0, 0.4, 0.8, 1.2] as const;
export const SUNPIN = [0, 0.05, 0.1, 0.15] as const;
export const MAP = [0, 0.06, 0.12, 0.18] as const;

const pct = (x: number) => `${Math.round(x * 100)}%`;

export const TRINKETS: Trinket[] = [
  { id: "thimble", name: "Brass Thimble", text: (r) => `Your first weapon starts ${by(r, THIMBLE)} ${by(r, THIMBLE) === 1 ? "level" : "levels"} higher.`, unlock: null },
  { id: "bead", name: "Glass Bead", text: (r) => `Hearts heal ${by(r, BEAD)} HP more.`, unlock: null },
  { id: "map", name: "Night Map", text: (r) => `Experience gems give ${pct(by(r, MAP))} more XP.`, unlock: null },
  { id: "stub", name: "Candle Stub", text: (r) => `Once a run, a killing blow leaves you at ${pct(by(r, STUB))} HP instead.`, unlock: { feat: "dawn" } },
  { id: "lodestone", name: "Lodestone", text: (r) => `A magnet also heals ${by(r, LODESTONE)} HP.`, unlock: { feat: "k1000" } },
  { id: "bell", name: "Bell Charm", text: (r) => `Each elite you kill heals ${by(r, BELL)} HP.`, unlock: { feat: "awake" } },
  { id: "purse", name: "Ember Purse", text: (r) => `Ember coins pay ${pct(by(r, PURSE))} more gold.`, unlock: { feat: "chests" } },
  { id: "ink", name: "Ink Pot", text: (r) => `+${by(r, INK)} ${by(r, INK) === 1 ? "Banish" : "Banishes"} per run.`, unlock: { feat: "full" } },
  { id: "locket", name: "Iron Locket", text: (r) => `Below ${pct(LOCKET_AT)} of your max HP, hits deal ${pct(by(r, LOCKET))} less damage.`, unlock: { feat: "nowind" } },
  { id: "chart", name: "Star Chart", text: (r) => `Each chest has a ${pct(by(r, CHART))} chance of one more prize.`, unlock: { feat: "shrines" } },
  { id: "hook", name: "Lantern Hook", text: (r) => `Flash Powder drops ${pct(by(r, HOOK))} more often.`, unlock: { feat: "moth" } },
  { id: "sunpin", name: "Sun Pin", text: (r) => `Your skill starts the night ready, and its cooldown is ${pct(by(r, SUNPIN))} shorter.`, unlock: { night: 2 } },
];

/**
 * Trinkets that do nothing in Long Shadow, and why: its ring has no crowd, so
 * no XP gems, magnets, ember coins or elites. The menus say so when a player
 * gears up for it, so a slot and its gold are not spent there by mistake.
 */
export const SHADOW_IDLE: Partial<Record<TrinketId, string>> = {
  map: "it has no XP gems",
  lodestone: "it has no magnets",
  purse: "it has no ember coins",
  bell: "it has no elites",
};

export function trinketById(id: string): Trinket | undefined {
  return TRINKETS.find((t) => t.id === id);
}

/** Gold for the next rank of a trinket (rank is the rank owned now, 1 or 2). */
export function trinketCost(rank: number): number {
  return rank * 150;
}

/** The key a run's Levels map uses for a worn trinket. */
export const trinketKey = (id: TrinketId) => `t:${id}`;

/** A worn trinket's rank in a run (0 when not worn). */
export function tl(l: Levels, id: TrinketId): number {
  const v = l[trinketKey(id)];
  return typeof v === "number" && v > 0 ? Math.min(TRINKET_MAX, Math.floor(v)) : 0;
}

/** A trinket's number at the rank worn in a run. */
export function tv(l: Levels, id: TrinketId, xs: readonly number[]): number {
  return by(tl(l, id), xs);
}
