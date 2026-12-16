/**
 * Merge Isle's achievements and lifetime records.
 */
import { Journal, type Feat, type Rec } from "../core/journal";
import { NAMED, buildingName } from "./content";
import { totalStars } from "./endgame";
import type { Game } from "./state";
import { CURIO_COUNT, CURIO_MAX, SETS, setDone } from "./voyage";

const setsDone = (g: Game) => SETS.filter((_, k) => setDone(g, k)).length;

export interface FeatCtx {
  g: Game;
  gulls: number;
  /** Lifetime merges, so a Hut from a crate is not a merge. */
  merges: number;
  /** Lifetime orders shipped and festival tracks finished. */
  orders: number;
  festivals: number;
  /** Lifetime days with all three daily tasks done. */
  sweeps: number;
}

export const FEATS: Feat<FeatCtx>[] = [
  { id: "hut", name: "First Merge", text: "Merge two Tents into a Hut.", test: (c) => c.merges >= 1 },
  { id: "mill", name: "Wind in the Sails", text: "Build a Windmill.", test: (c) => c.g.found >= 5 },
  { id: "light", name: "Beacon", text: "Build a Lighthouse.", test: (c) => c.g.found >= 10 },
  { id: "palace", name: "Royal Isle", text: "Build a Palace.", test: (c) => c.g.found >= NAMED },
  { id: "wonder", name: "Wonder of the World", text: "Merge two Palaces into a Wonder.", test: (c) => c.g.found > NAMED },
  { id: "wonder5", name: "Wonder Collector", text: "Reach Wonder 5.", test: (c) => c.g.found >= NAMED + 5 },
  { id: "sail", name: "Set Sail", text: "Sail on from your first island.", test: (c) => c.g.sails >= 1 },
  { id: "charted", name: "Charted Seas", text: "Reach the first Far Isle.", test: (c) => c.g.mode === "run" && c.g.isle.idx >= 6 },
  { id: "far5", name: "Beyond the Charts", text: "Reach Far Isle 5.", test: (c) => c.g.mode === "run" && c.g.isle.idx >= 10 },
  { id: "crew", name: "Many Hands", text: "Hire a Merge Crew.", test: (c) => c.g.isle.shop.crew > 0 },
  { id: "land", name: "Every Acre", text: "Open every plot on an island.", test: (c) => c.g.isle.shop.land >= 9 },
  { id: "gull", name: "Gull Whisperer", text: "Catch 10 golden gulls.", test: (c) => c.gulls >= 10 },
  { id: "million", name: "Millionaire", text: "Earn a million coins on one island.", test: (c) => c.g.isle.earned >= 1e6 },
  { id: "billion", name: "Tycoon", text: "Earn a billion coins on one island.", test: (c) => c.g.isle.earned >= 1e9 },
  { id: "pearls", name: "Pearl Diver", text: "Earn 500 Pearls in all.", test: (c) => c.g.fame >= 500 },
  { id: "order", name: "Ship Ahoy", text: "Ship your first order.", test: (c) => c.orders >= 1 },
  { id: "order50", name: "Trade Winds", text: "Ship 50 orders.", test: (c) => c.orders >= 50 },
  { id: "star", name: "Rising Star", text: "Earn a mastery star.", test: (c) => totalStars(c.g) >= 1 },
  { id: "star30", name: "Master Builder", text: "Earn 30 mastery stars.", test: (c) => totalStars(c.g) >= 30 },
  { id: "fest", name: "Festival Champion", text: "Finish a festival track.", test: (c) => c.festivals >= 1 },
  { id: "relic3", name: "Shell Keeper", text: "Earn 3 Golden Shells.", test: (c) => (c.g.relics ?? 0) >= 3 },
  { id: "shell7", name: "Beachcomber", text: "Collect 7 daily gifts.", test: (c) => (c.g.daily?.shells ?? 0) >= 7 },
  { id: "shell30", name: "Regular", text: "Collect 30 daily gifts.", test: (c) => (c.g.daily?.shells ?? 0) >= 30 },
  { id: "sweep", name: "Busy Day", text: "Finish all three daily tasks in one day.", test: (c) => c.sweeps >= 1 },
  { id: "sweep10", name: "Harbor Regular", text: "Finish all daily tasks on 10 days.", test: (c) => c.sweeps >= 10 },
  { id: "voyage", name: "Off to Sea", text: "Bring the boat back from a trip.", test: (c) => (c.g.voyages ?? 0) >= 1 },
  { id: "voyage30", name: "Old Salt", text: "Finish 30 boat trips.", test: (c) => (c.g.voyages ?? 0) >= 30 },
  { id: "set", name: "Full Set", text: "Find all 5 treasures from one island.", test: (c) => setsDone(c.g) >= 1 },
  { id: "set6", name: "Curator", text: "Find all 30 treasures.", test: (c) => setsDone(c.g) >= SETS.length },
  { id: "curio5", name: "Polished", text: "Raise a treasure to level 5.", test: (c) => (c.g.curios ?? []).some((n) => n >= CURIO_MAX) },
  { id: "curioAll", name: "Museum Piece", text: "Raise every treasure to level 5.", test: (c) => (c.g.curios ?? []).filter((n) => n >= CURIO_MAX).length >= CURIO_COUNT },
  { id: "rush", name: "Rush Hour", text: "Earn 100K coins in one Island Rush.", test: (c) => c.g.mode === "daily" && c.g.isle.earned >= 1e5 },
];

export const RECORDS: Rec[] = [
  { key: "merges", label: "Merges" },
  { key: "builds", label: "Buildings bought" },
  { key: "gulls", label: "Gulls caught" },
  { key: "orders", label: "Orders shipped" },
  { key: "festivals", label: "Festivals finished" },
  { key: "sails", label: "Islands sailed from" },
  { key: "tasks", label: "Daily tasks done" },
  { key: "shells", label: "Daily gifts" },
  { key: "voyages", label: "Boat trips" },
  { key: "curios", label: "Treasures found" },
  { key: "bestFound", label: "Best building", show: (n) => buildingName(n) },
  { key: "farthest", label: "Farthest island", show: (n) => `Island ${n}` },
];

export const journal = new Journal<FeatCtx>("merge-isle", FEATS, RECORDS);
