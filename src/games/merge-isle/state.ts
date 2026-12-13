/**
 * Merge Isle's saved state. Everything here is plain data, so a game saves as
 * JSON and the rules in rules.ts stay testable without a browser.
 */
import type { PerkId, ShopId } from "./content";

export type Shop = Record<ShopId, number>;
export type Perks = Record<PerkId, number>;

export interface Isle {
  /** Island number, 0 for the first. */
  idx: number;
  /** Building level on each plot, 0 for empty. Closed plots stay 0. */
  plots: number[];
  coins: number;
  /** Coins earned on this island, which sets the Pearls a sail pays. */
  earned: number;
  /** Buildings bought on this island; each one raises the next price. */
  builds: number;
  shop: Shop;
  /** Seconds to the next crate. */
  crateT: number;
  /** Crates that arrived while every plot was full, by building level. */
  queue: number[];
  /** Highest building level on this island. */
  best: number;
  /** Seconds of double income left from the golden gull. */
  boost: number;
  /** Seconds to the next gull, and seconds the current one stays. */
  gullT: number;
  gull: number;
  crewT: number;
  /** Seconds played on this island. */
  time: number;
}

export interface Game {
  v: 1;
  mode: "run" | "daily";
  seed: number;
  /** Random generator state. */
  rng: number;
  isle: Isle;
  /** Pearls to spend, and all Pearls ever earned (the Fame score). */
  pearls: number;
  fame: number;
  perks: Perks;
  /** Highest building level ever reached, for the collection book. */
  found: number;
  sails: number;
  /** Wall-clock time of the last update, for earnings while away. */
  seen: number;
}

export type Fx =
  | { k: "spawn"; at: number; lv: number; how: "crate" | "build" }
  | { k: "merge"; at: number; from: number; lv: number }
  | { k: "move"; at: number; from: number }
  | { k: "coins"; at: number; n: number }
  | { k: "new"; lv: number }
  | { k: "goal" }
  | { k: "gull" }
  | { k: "gullIn" }
  | { k: "full" };

export const noShop = (): Shop => ({ tools: 0, builder: 0, harbor: 0, land: 0, crew: 0 });
export const noPerks = (): Perks => ({ gold: 0, quick: 0, lucky: 0, start: 0, nap: 0, merchant: 0 });
