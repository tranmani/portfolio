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
  { id: "b256", name: "First flower", text: "Make a 256 tile.", test: (c) => c.top >= 8 },
  { id: "b512", name: "Green thumb", text: "Make a 512 tile.", opens: "Hard mode", test: (c) => c.top >= WILD_AT },
  { id: "b2048", name: "Garden of legend", text: "Make a 2048 tile.", test: (c) => c.top >= 11 },
  { id: "b8k", name: "Giant bloom", text: "Make an 8k tile.", test: (c) => c.top >= 13 },
  { id: "chain5", name: "Cascade", text: "Get a 5x combo.", test: (c) => c.chain >= 5 },
  { id: "chain8", name: "Waterfall", text: "Get an 8x combo.", test: (c) => c.chain >= 8 },
  { id: "gulp3", name: "Big appetite", text: "Merge one tile with three matches at once.", test: (c) => c.gulp >= 3 },
  { id: "bare", name: "Bare hands", text: "Make a 512 in Classic without using a power-up.", test: (c) => c.mode === "classic" && c.top >= WILD_AT && c.toolsUsed === 0 },
  { id: "daily10k", name: "Daily gardener", text: "Score 10,000 in a Daily.", test: (c) => c.mode === "daily" && c.score >= 10000 },
  { id: "long", name: "Long season", text: "Drop 500 tiles in one game.", test: (c) => c.drops >= 500 },
  { id: "weed30", name: "Weeder", text: "Break 30 blockers in one Hard mode game.", test: (c) => c.mode === "wild" && c.weeds >= 30 },
  { id: "wild1k", name: "Wild bloom", text: "Make a 1024 in Hard mode.", test: (c) => c.mode === "wild" && c.top >= 10 },
];

export const RECORDS: readonly Rec[] = [
  { key: "top", label: "Highest tile", show: label },
  { key: "chain", label: "Best combo" },
  { key: "drops", label: "Tiles dropped" },
  { key: "weeds", label: "Blockers broken" },
  { key: "games", label: "Games played" },
];
