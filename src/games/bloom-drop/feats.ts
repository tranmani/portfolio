import type { Feat, Rec } from "../core/journal";
import { label } from "./logic";

/**
 * Bloom Drop's long game: feats that ask for bigger blooms, longer chains and
 * cleaner play, and Wild garden, opened by growing a 512, where weeds push up
 * from below and only merges next to them clear them.
 */
export interface Ctx {
  mode: string;
  top: number;
  chain: number;
  /** Most tiles one seed swallowed in a single merge. */
  gulp: number;
  score: number;
  drops: number;
  weeds: number;
  toolsUsed: number;
}

/** The exponent that opens Wild garden: 2^9 = 512. */
export const WILD_AT = 9;

export const FEATS: readonly Feat<Ctx>[] = [
  { id: "b256", name: "First flower", text: "Grow a 256.", test: (c) => c.top >= 8 },
  { id: "b512", name: "Green thumb", text: "Grow a 512.", opens: "Wild garden", test: (c) => c.top >= WILD_AT },
  { id: "b2048", name: "Garden of legend", text: "Grow a 2048.", test: (c) => c.top >= 11 },
  { id: "b8k", name: "Giant bloom", text: "Grow an 8k.", test: (c) => c.top >= 13 },
  { id: "chain5", name: "Cascade", text: "Set off a chain five merges long.", test: (c) => c.chain >= 5 },
  { id: "chain8", name: "Waterfall", text: "Set off a chain eight merges long.", test: (c) => c.chain >= 8 },
  { id: "gulp3", name: "Big appetite", text: "Merge one seed with three matches at once.", test: (c) => c.gulp >= 3 },
  { id: "bare", name: "Bare hands", text: "Grow a 512 in Classic without using a tool.", test: (c) => c.mode === "classic" && c.top >= WILD_AT && c.toolsUsed === 0 },
  { id: "daily10k", name: "Daily gardener", text: "Score 10,000 on a daily garden.", test: (c) => c.mode === "daily" && c.score >= 10000 },
  { id: "long", name: "Long season", text: "Drop 500 seeds in one game.", test: (c) => c.drops >= 500 },
  { id: "weed30", name: "Weeder", text: "Clear 30 weeds in one Wild garden.", test: (c) => c.mode === "wild" && c.weeds >= 30 },
  { id: "wild1k", name: "Wild bloom", text: "Grow a 1024 in Wild garden.", test: (c) => c.mode === "wild" && c.top >= 10 },
];

export const RECORDS: readonly Rec[] = [
  { key: "top", label: "Biggest bloom", show: label },
  { key: "chain", label: "Longest chain" },
  { key: "drops", label: "Seeds dropped" },
  { key: "weeds", label: "Weeds cleared" },
  { key: "games", label: "Gardens" },
];
