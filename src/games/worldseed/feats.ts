/**
 * Worldseed's achievements and lifetime records. Four of them open new
 * gardeners; a win at the highest Bloom level open opens the next level.
 */
import { Journal, type Feat, type Rec } from "../core/journal";
import { GARDENERS, MAX_BLOOM, VOYAGE, type GardenerId } from "./content";
import type { Voyage } from "./state";

export interface FeatCtx {
  v: Voyage;
  /** Worlds bloomed this voyage. */
  bloomed: number;
  /** The nine-world voyage is complete. */
  won: boolean;
  daily: boolean;
  gardenerWins: (g: GardenerId) => number;
}

export const FEATS: Feat<FeatCtx>[] = [
  { id: "first", name: "First Green", text: "Bloom your first world.", test: (c) => c.bloomed >= 1 },
  { id: "tide", name: "High Tide", text: "Keep 8 living water tiles on one world.", opens: "Marlo the Tidekeeper", test: (c) => c.v.best.water >= 8 },
  { id: "dune", name: "Sand Singer", text: "Bloom 2 Dune Worlds in one voyage.", opens: "Sabi the Dune Sage", test: (c) => c.v.best.dune >= 2 },
  { id: "forest", name: "Old Growth", text: "Grow a forest of 5 touching Trees.", opens: "Ivo the Forester", test: (c) => c.v.best.forest >= 5 },
  { id: "win", name: "Worldseed", text: `Bloom all ${VOYAGE} worlds of a voyage.`, opens: "Nyx the Comet Keeper and Bloom level 1", test: (c) => c.won && !c.daily },
  { id: "system", name: "Star Hopper", text: "Bloom the wild world of the first system.", test: (c) => c.bloomed >= 3 },
  { id: "reef", name: "Reef Builder", text: "Grow 4 Coral that all touch one Coral.", test: (c) => c.v.best.reef >= 5 },
  { id: "bees", name: "Bee Garden", text: "Have one Blossom yield 11 or more.", test: (c) => c.v.best.blossom >= 11 },
  { id: "season", name: "Spring Flood", text: "Gather 80 Life in one season.", test: (c) => c.v.best.season >= 80 },
  { id: "fast", name: "Early Bloom", text: "Bloom a world in 5 seasons or fewer.", test: (c) => c.v.best.fastest > 0 && c.v.best.fastest <= 5 },
  { id: "comets", name: "Star Catcher", text: "Live through 8 meteor impacts in one voyage.", test: (c) => c.v.best.comets >= 8 },
  { id: "wonders", name: "Collector", text: "Hold 6 Wonders at once.", test: (c) => c.v.wonders.length >= 6 },
  { id: "endless", name: "Beyond the Map", text: "Bloom 3 worlds in the Endless.", test: (c) => c.bloomed >= VOYAGE + 3 },
  { id: "endless9", name: "Long Voyage", text: "Bloom 9 worlds in the Endless.", test: (c) => c.bloomed >= VOYAGE + 9 },
  { id: "bloom5", name: "Hardy Seeds", text: "Win at Bloom level 5 or higher.", test: (c) => c.won && !c.daily && c.v.bloomLv >= 5 },
  { id: "bloom10", name: "Full Bloom", text: `Win at Bloom level ${MAX_BLOOM}.`, test: (c) => c.won && !c.daily && c.v.bloomLv >= MAX_BLOOM },
  { id: "all", name: "Five Gardens", text: "Win a voyage with every gardener.", test: (c) => GARDENERS.every((g) => c.gardenerWins(g.id) > 0) },
  { id: "daily", name: "Daily Seed", text: "Bloom all three worlds of a Daily.", test: (c) => c.daily && c.won },
];

export const RECORDS: Rec[] = [
  { key: "runs", label: "Voyages" },
  { key: "wins", label: "Voyages won" },
  { key: "worlds", label: "Worlds bloomed" },
  { key: "life", label: "Life gathered" },
  { key: "bestWorlds", label: "Most worlds in one voyage" },
  { key: "bloomOpen", label: "Highest Bloom level open", show: (n) => `Level ${n}` },
];

export const journal = new Journal<FeatCtx>("worldseed", FEATS, RECORDS);

export const gardenerOpen = (id: GardenerId): boolean => {
  const g = GARDENERS.find((x) => x.id === id);
  return !!g && (!g.feat || journal.has(g.feat));
};
