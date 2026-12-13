/**
 * Merge Isle's fixed data: the building ladder, the islands, the shop that
 * resets on every island and the Pearl perks that never reset. Rules live in
 * rules.ts; nothing here changes during play.
 */

/** Named buildings. Past the last one, merges keep going as Wonders. */
export const BUILDINGS = [
  "Tent",
  "Hut",
  "Cabin",
  "Cottage",
  "Windmill",
  "Farmhouse",
  "Inn",
  "Clock Tower",
  "Manor",
  "Lighthouse",
  "Castle",
  "Palace",
] as const;
export const NAMED = BUILDINGS.length;

export function buildingName(level: number): string {
  return level <= NAMED ? BUILDINGS[level - 1]! : `Wonder ${level - NAMED}`;
}

/** The building's name with "a" or "an" in front: "an Inn", "a Windmill". */
export function aBuilding(level: number): string {
  const n = buildingName(level);
  return `${/^[AEIOU]/.test(n) ? "an" : "a"} ${n}`;
}

/** Plot grid: 6 columns by 5 rows. Land opens from the middle outwards. */
export const COLS = 6;
export const ROWS = 5;
export const MAX_PLOTS = COLS * ROWS;
export const START_PLOTS = 12;

/** Plot indexes in the order the land opens: nearest the middle first. */
export const OPEN_ORDER: readonly number[] = Array.from({ length: MAX_PLOTS }, (_, i) => i).sort((a, b) => {
  const d = (i: number) => Math.hypot((i % COLS) - (COLS - 1) / 2, Math.floor(i / COLS) - (ROWS - 1) / 2) + i * 1e-4;
  return d(a) - d(b);
});

export type Tree = "oak" | "palm" | "pine" | "shroom" | "ember" | "cloud";

export interface IslandDef {
  name: string;
  /** Building level that lets the player sail on. */
  goal: number;
  /** The island's rule twist, one plain sentence. */
  twist: string;
  tree: Tree;
  grass: number;
  sand: number;
  sea: number;
  sky: [number, number];
  /** Roof and wall colours for the buildings. */
  roof: number;
  wall: number;
  /** Crates come this much more often (0.5 = twice as often). */
  crate?: number;
  /** Every merge pays this many seconds of the new building's income. */
  mergePay?: number;
  /** Crates hold buildings this many levels higher. */
  crateUp?: number;
  /** Income multiplier, and plots taken away. */
  income?: number;
  fewer?: number;
  /** Taps pay this many times as much. */
  tapPay?: number;
}

export const ISLANDS: readonly IslandDef[] = [
  { name: "Meadow Isle", goal: 10, twist: "A gentle start. Build a Lighthouse to sail on.", tree: "oak", grass: 0x7cc35a, sand: 0xf0d79a, sea: 0x3fb8d8, sky: [0x8fd3ff, 0xe8f7ff], roof: 0xd9534f, wall: 0xfbf1dc },
  { name: "Palm Cove", goal: 11, twist: "Crates wash ashore twice as fast.", tree: "palm", grass: 0x9bd067, sand: 0xf6dc8e, sea: 0x2fc7c9, sky: [0x7fd6f2, 0xfff1d0], roof: 0x2f9e8f, wall: 0xfff6e2, crate: 0.5 },
  { name: "Frost Isle", goal: 12, twist: "Every merge pays 30 seconds of the new building's income.", tree: "pine", grass: 0xe8f2f7, sand: 0xc9d8e2, sea: 0x4a8fc0, sky: [0xa9c8e8, 0xf2f7fb], roof: 0x3b6fb6, wall: 0xf4efe6, mergePay: 30 },
  { name: "Shroom Hollow", goal: 12, twist: "Crates hold a Hut instead of a Tent.", tree: "shroom", grass: 0x8bbf6a, sand: 0xe6c89a, sea: 0x5aa6b8, sky: [0xb6a6e8, 0xfde6f0], roof: 0xc0406a, wall: 0xfdf0e0, crateUp: 1 },
  { name: "Ember Isle", goal: 13, twist: "Buildings earn three times as much, but four plots are lava.", tree: "ember", grass: 0x6b5a52, sand: 0x3d3438, sea: 0x2b5f7a, sky: [0xf4a06a, 0x5a3c5e], roof: 0x9c3d2a, wall: 0xe0b48a, income: 3, fewer: 4 },
  { name: "Cloud Isle", goal: 13, twist: "A tap on a building pays four times as much.", tree: "cloud", grass: 0xbfe7c8, sand: 0xffffff, sea: 0x9fd8f5, sky: [0xffd6ec, 0xd8f0ff], roof: 0xf2b84b, wall: 0xffffff, tapPay: 4 },
];

/** Islands past the charted six repeat their looks with a goal that keeps rising. */
export function islandDef(i: number): IslandDef {
  if (i < ISLANDS.length) return ISLANDS[i]!;
  const base = ISLANDS[i % ISLANDS.length]!;
  const k = i - ISLANDS.length + 1;
  const goal = 13 + Math.ceil(k / 2);
  return { ...base, name: `Far Isle ${k}`, goal, twist: `${base.twist} Uncharted waters: build ${aBuilding(goal)} to sail on.` };
}

export type ShopId = "tools" | "builder" | "harbor" | "land" | "crew";

export interface ShopDef {
  id: ShopId;
  name: string;
  /** What level lv gives on island `isle` with `quick` levels of Swift Tides. */
  text: (lv: number, isle: number, quick: number) => string;
  max: (isle: number, quick: number) => number;
  /** Price of the next level, before the Merchant perk. */
  cost: (lv: number) => number;
}

export const SHOP: readonly ShopDef[] = [
  { id: "tools", name: "Better Tools", text: (lv) => `Every building earns ×${(1.35 ** lv).toFixed(2)}`, max: () => 40, cost: (lv) => 60 * 2.6 ** lv },
  { id: "builder", name: "Builder", text: (lv) => `Build gives ${aBuilding(lv + 1)}`, max: (isle) => Math.max(1, islandDef(isle).goal - 4), cost: (lv) => 400 * 14 ** lv },
  {
    id: "harbor",
    name: "Harbor",
    text: (lv, isle, quick) => `A free crate every ${crateGap(lv, quick, islandDef(isle).crate ?? 1).toFixed(1)} s`,
    max: (isle, quick) => harborMax(quick, islandDef(isle).crate ?? 1),
    cost: (lv) => 80 * 2.4 ** lv,
  },
  { id: "land", name: "More Land", text: (lv) => (lv ? `${2 * lv} extra plots` : "The starting plots"), max: () => (MAX_PLOTS - START_PLOTS) / 2, cost: (lv) => 150 * 3.6 ** lv },
  { id: "crew", name: "Merge Crew", text: (lv) => (lv ? `Merges a pair for you every ${crewGap(lv).toFixed(1)} s` : "No crew yet"), max: () => 10, cost: (lv) => 3000 * 5 ** lv },
];

export const shopDef = (id: ShopId): ShopDef => SHOP.find((s) => s.id === id)!;

export function crateGap(harbor: number, quick: number, mult: number): number {
  return Math.max(CRATE_FLOOR, 10 * 0.86 ** harbor * 0.92 ** quick * mult);
}

const CRATE_FLOOR = 1.5;

/** Harbor levels that still make crates faster: none are sold past the floor. */
export function harborMax(quick: number, mult: number): number {
  let lv = 0;
  while (lv < 12 && 10 * 0.86 ** lv * 0.92 ** quick * mult > CRATE_FLOOR) lv++;
  return lv;
}

export function crewGap(lv: number): number {
  return Math.max(1, 12 * 0.8 ** (lv - 1));
}

export type PerkId = "gold" | "quick" | "lucky" | "start" | "nap" | "merchant";

export interface PerkDef {
  id: PerkId;
  name: string;
  text: (lv: number) => string;
  max: number;
  cost: (lv: number) => number;
}

export const PERKS: readonly PerkDef[] = [
  { id: "gold", name: "Golden Hands", text: (lv) => `All income ×${(1 + 0.5 * lv).toFixed(1)}`, max: 50, cost: (lv) => Math.ceil(3 * 1.45 ** lv) },
  { id: "quick", name: "Swift Tides", text: (lv) => `Crates come ${Math.round((1 - 0.92 ** lv) * 100)}% sooner`, max: 15, cost: (lv) => Math.ceil(4 * 1.5 ** lv) },
  { id: "lucky", name: "Lucky Crates", text: (lv) => `${lv * 6}% of crates hold a building one level higher`, max: 10, cost: (lv) => Math.ceil(5 * 1.6 ** lv) },
  { id: "start", name: "Head Start", text: (lv) => `Start every island with ${shortCoins(startCoins(lv))} coins`, max: 20, cost: (lv) => Math.ceil(4 * 1.55 ** lv) },
  { id: "nap", name: "Long Nap", text: (lv) => `Earn while away for up to ${2 + 2 * lv} hours`, max: 11, cost: (lv) => Math.ceil(3 * 1.7 ** lv) },
  { id: "merchant", name: "Merchant", text: (lv) => `Shop prices −${Math.round((1 - 0.9 ** lv) * 100)}%`, max: 10, cost: (lv) => Math.ceil(6 * 1.7 ** lv) },
];

export const perkDef = (id: PerkId): PerkDef => PERKS.find((p) => p.id === id)!;

export function startCoins(lv: number): number {
  return lv ? Math.round(200 * 4 ** lv) : 0;
}

/** 1.2K, 3.4M and so on, for coins in perk texts. */
/** A per-second rate: small ones keep a decimal, so the roof labels add up to the HUD total. */
export function shortRate(n: number): string {
  return n < 100 ? String(Math.floor(n * 10) / 10) : shortCoins(n);
}

export function shortCoins(n: number): string {
  if (n < 1000) return String(Math.floor(n));
  const units = ["K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"];
  let u = -1;
  while (n >= 1000 && u < units.length - 1) {
    n /= 1000;
    u++;
  }
  return `${n >= 100 ? Math.floor(n) : n >= 10 ? n.toFixed(1).replace(/\.0$/, "") : n.toFixed(2).replace(/\.?0+$/, "")}${units[u]}`;
}

/** Daily Rush: five minutes on a set island, no perks. */
export const RUSH_SECONDS = 300;
