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
  /** Harbor orders waiting at the dock, seconds to the next ship, and orders filled here. */
  orders?: Order[];
  shipT?: number;
  delivered?: number;
  // Island mechanics, each only on the islands that have it.
  /** Frozen buildings: the plot, the level inside, and merges beside it still needed to thaw it. */
  ice?: Ice[];
  /** Dig spots, and seconds to the next one. */
  digs?: number[];
  digT?: number;
  /** The sunlit plots, and seconds before the sun moves. */
  sun?: number[];
  sunT?: number;
  /** Links in the current merge chain, and seconds left to extend it. */
  chain?: number;
  chainT?: number;
  /** Lava plots cooled into land, and merges beside the lava toward the next one. */
  cooled?: number;
  heat?: number;
}

export interface Ice {
  p: number;
  lv: number;
  hp: number;
}

/** A ship at the dock that wants one building, and the Pearls it adds to the coins it pays. */
export interface Order {
  lv: number;
  pearls: number;
  /** Seconds before the ship gives up and sails off. Older saves have none and wait a full spell. */
  t?: number;
}

/** The weekly festival: its Monday, the points earned and the reward tiers reached. */
export interface Fest {
  week: string;
  pts: number;
  got: number;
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
  /** Lifetime merges into each building level (index = level), for mastery stars. */
  mastery?: number[];
  fest?: Fest;
  /** Festival relics: each one raises all income for good. */
  relics?: number;
  /** Festival gift crates still waiting for an empty plot. Kept on the game, so sailing never loses them. */
  gifts?: number;
  /** The tide calendar and today's tasks. Island Rush has none. */
  daily?: Daily;
  /** The boat while it is out, copies held of each curio, and voyages completed. */
  voyage?: Voyage;
  curios?: number[];
  voyages?: number;
}

/** A voyage under way: the curio set it sails for, its length (index into LENGTHS) and wall-clock start and end. */
export interface Voyage {
  set: number;
  len: number;
  start: number;
  end: number;
}

/** What a daily task counts. */
export type TaskStat = "merge" | "big" | "order" | "gull" | "tap" | "build" | "shop" | "fest";

/** One of today's tasks and how far it has come. */
export interface DTask {
  id: TaskStat;
  prog: number;
  paid: boolean;
}

/** The tide calendar (the last UTC day a shell was collected, "" for none, and shells collected in all) and today's tasks. */
export interface Daily {
  day: string;
  shells: number;
  /** The UTC day the tasks were dealt for, and whether the bonus for finishing all three was paid. */
  tday: string;
  tasks: DTask[];
  swept: boolean;
}

export type Fx =
  | { k: "spawn"; at: number; lv: number; how: "crate" | "build" }
  | { k: "merge"; at: number; from: number; lv: number }
  | { k: "move"; at: number; from: number }
  | { k: "coins"; at: number; n: number }
  | { k: "new"; lv: number }
  | { k: "goal" }
  | { k: "gull"; n: number }
  | { k: "gullIn" }
  | { k: "full" }
  | { k: "ship"; lv: number }
  | { k: "sailed"; lv: number }
  | { k: "order"; at: number; lv: number; n: number; pearls: number }
  | { k: "star"; lv: number; stars: number }
  | { k: "fest"; tier: number; text: string }
  | { k: "chain"; at: number; links: number; n: number }
  | { k: "crack"; at: number; hp: number }
  | { k: "thaw"; at: number; lv: number }
  | { k: "dig"; at: number; what: "pearls" | "crate" | "coins"; n: number }
  | { k: "cool"; at: number }
  | { k: "sun" }
  | { k: "task"; id: TaskStat; pearls: number }
  | { k: "sweep"; pearls: number }
  | { k: "marks"; dig?: number };

export const noShop = (): Shop => ({ tools: 0, builder: 0, harbor: 0, land: 0, crew: 0 });
export const noPerks = (): Perks => ({ gold: 0, quick: 0, lucky: 0, start: 0, nap: 0, merchant: 0 });
