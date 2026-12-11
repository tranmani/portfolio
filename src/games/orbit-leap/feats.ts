import type { Feat, Rec } from "../core/journal";
import { DEEP_START, ZONES } from "./world";

/**
 * Orbit Leap's long game: feats for height, clean flying and stars, and Deep
 * start, opened by reaching the Ember reach, which drops you straight into the
 * hard part of the galaxy where two far zones wait.
 */
export interface Ctx {
  mode: string;
  /** Height reached, counted from the bottom of the galaxy. */
  height: number;
  chain: number;
  stars: number;
  score: number;
  /** True while the free second chance is still unused. */
  clean: boolean;
  skipped: number;
}

export const FEATS: readonly Feat<Ctx>[] = [
  { id: "p15", name: "Lift-off", text: "Reach the Violet drift.", test: (c) => c.height >= ZONES[1].from },
  { id: "p35", name: "Stargazer", text: "Reach the Glass nebula.", test: (c) => c.height >= ZONES[2].from },
  { id: "p60", name: "Into the fire", text: "Reach the Ember reach.", opens: "Deep start", test: (c) => c.height >= DEEP_START },
  { id: "p90", name: "Deep diver", text: "Reach the deep.", test: (c) => c.height >= ZONES[4].from },
  { id: "p130", name: "Far shore", text: "Reach the Far shore.", test: (c) => c.height >= ZONES[5].from },
  { id: "p180", name: "The edge", text: "Reach the Edge of everything.", test: (c) => c.height >= ZONES[6].from },
  { id: "chain5", name: "Smooth flyer", text: "Chain five perfect catches.", test: (c) => c.chain >= 5 },
  { id: "chain9", name: "Ring skimmer", text: "Reach a x9 multiplier.", test: (c) => c.chain >= 8 },
  { id: "stars25", name: "Star catcher", text: "Collect 25 stars in one run.", test: (c) => c.stars >= 25 },
  { id: "skip", name: "Long jump", text: "Skip a planet in one leap.", test: (c) => c.skipped >= 1 },
  { id: "clean60", name: "No second chances", text: "Reach the Ember reach without the second chance.", test: (c) => c.clean && c.height >= DEEP_START },
  { id: "daily", name: "Daily pilot", text: "Reach planet 40 in a daily galaxy.", test: (c) => c.mode === "daily" && c.height >= 40 },
];

export const RECORDS: readonly Rec[] = [
  { key: "height", label: "Highest planet" },
  { key: "chain", label: "Longest perfect chain" },
  { key: "stars", label: "Stars collected" },
  { key: "leaps", label: "Catches" },
  { key: "runs", label: "Runs" },
];
