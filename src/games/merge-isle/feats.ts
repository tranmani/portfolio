/**
 * Merge Isle's achievements and lifetime records.
 */
import { Journal, type Feat, type Rec } from "../core/journal";
import { NAMED, buildingName } from "./content";
import type { Game } from "./state";

export interface FeatCtx {
  g: Game;
  gulls: number;
  /** Lifetime merges, so a Hut from a crate is not a merge. */
  merges: number;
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
  { id: "rush", name: "Rush Hour", text: "Earn 100K coins in one Island Rush.", test: (c) => c.g.mode === "daily" && c.g.isle.earned >= 1e5 },
];

export const RECORDS: Rec[] = [
  { key: "merges", label: "Merges" },
  { key: "builds", label: "Buildings bought" },
  { key: "gulls", label: "Gulls caught" },
  { key: "sails", label: "Islands sailed from" },
  { key: "bestFound", label: "Best building", show: (n) => buildingName(n) },
  { key: "farthest", label: "Farthest island", show: (n) => `Island ${n}` },
];

export const journal = new Journal<FeatCtx>("merge-isle", FEATS, RECORDS);
