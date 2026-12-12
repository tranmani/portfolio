/**
 * Worldseed's data: the seed cards, Wonders, gardeners, world kinds, Bloom
 * levels and the permanent Observatory and Seed Vault. The rules in rules.ts
 * and voyage.ts read everything from here, and so do the card texts, so a
 * number on a card is the number the game uses.
 */

export type Terrain = "water" | "sand" | "rock" | "ice" | "ash";

export type CardId =
  | "lichen"
  | "algae"
  | "dunegrass"
  | "moss"
  | "kelp"
  | "meadow"
  | "tree"
  | "coral"
  | "blossom"
  | "cactus"
  | "fern"
  | "hive"
  | "burrow"
  | "nest"
  | "shoal"
  | "spring"
  | "thaw"
  | "ashfall"
  | "compost"
  | "sprout"
  | "sunflare"
  | "seedwind";

/** Pioneers start life on bare ground, growers and climax life grow on top of other life, fauna sit on bare ground, tools change the world. */
export type Kind = "pioneer" | "grower" | "climax" | "fauna" | "tool";

export interface CardDef {
  id: CardId;
  name: string;
  kind: Kind;
  cost: number;
  /** Cost of the upgraded card. */
  costPlus: number;
  /** Where it goes and what it yields, as printed on the card. */
  text: string;
  textPlus: string;
  /** 0 common, 1 uncommon, 2 rare: how often it shows up as a reward and what it costs at a Waystation. */
  rare: 0 | 1 | 2;
  /** Starlight to open it in the Seed Vault; 0 means open from the start. */
  vault: number;
  /** Card colour and the colour of its life on the planet. */
  hue: string;
}

export const CARDS: readonly CardDef[] = [
  { id: "lichen", name: "Lichen", kind: "pioneer", cost: 1, costPlus: 1, text: "Bare rock, ice or ash. Yields 1.", textPlus: "Bare rock, ice or ash. Yields 2.", rare: 0, vault: 0, hue: "#b9c46a" },
  { id: "algae", name: "Algae", kind: "pioneer", cost: 1, costPlus: 1, text: "Bare water. Yields 1, +1 for each touching water life.", textPlus: "Bare water. Yields 2, +1 for each touching water life.", rare: 0, vault: 0, hue: "#3fb08a" },
  { id: "dunegrass", name: "Dune Grass", kind: "pioneer", cost: 1, costPlus: 1, text: "Bare sand. Yields 1, +1 for each touching water tile.", textPlus: "Bare sand. Yields 2, +1 for each touching water tile.", rare: 0, vault: 0, hue: "#d8c56c" },
  { id: "moss", name: "Moss", kind: "grower", cost: 1, costPlus: 1, text: "Grows on Lichen. Yields 2, +1 for each touching Moss.", textPlus: "Grows on Lichen. Yields 3, +1 for each touching Moss.", rare: 0, vault: 0, hue: "#5f9e3a" },
  { id: "kelp", name: "Kelp", kind: "grower", cost: 1, costPlus: 1, text: "Grows on Algae. Yields 3.", textPlus: "Grows on Algae. Yields 4.", rare: 0, vault: 0, hue: "#2e8b6a" },
  { id: "meadow", name: "Meadow", kind: "grower", cost: 1, costPlus: 1, text: "Grows on Dune Grass or Moss. Yields 2, +1 for each touching Meadow.", textPlus: "Grows on Dune Grass or Moss. Yields 3, +1 for each touching Meadow.", rare: 0, vault: 0, hue: "#8cc94a" },
  { id: "tree", name: "Tree", kind: "climax", cost: 2, costPlus: 1, text: "Grows on Meadow or Moss. Yields 3, +1 for each touching Tree.", textPlus: "Grows on Meadow or Moss. Yields 3, +1 for each touching Tree.", rare: 1, vault: 0, hue: "#2f7d3b" },
  { id: "blossom", name: "Blossom", kind: "climax", cost: 1, costPlus: 1, text: "Grows on Meadow. Yields 2, +3 for each touching Hive.", textPlus: "Grows on Meadow. Yields 3, +3 for each touching Hive.", rare: 1, vault: 0, hue: "#ef7fb0" },
  { id: "hive", name: "Hive", kind: "fauna", cost: 2, costPlus: 2, text: "Bare land. Yields 1. Touching Blossoms yield +3.", textPlus: "Bare land. Yields 1. Touching Blossoms yield +3, touching Trees +1.", rare: 1, vault: 0, hue: "#f2b632" },
  { id: "spring", name: "Spring", kind: "tool", cost: 1, costPlus: 0, text: "Turns a bare sand, rock or ash tile into water.", textPlus: "Turns a bare sand, rock or ash tile into water.", rare: 0, vault: 0, hue: "#5ab4e8" },
  { id: "compost", name: "Compost", kind: "tool", cost: 0, costPlus: 0, text: "Clears any life from a tile, blight too. +5 Life.", textPlus: "Clears any life from a tile, blight too. +10 Life, draw a card.", rare: 0, vault: 0, hue: "#8a6a4a" },
  { id: "sprout", name: "Sprout", kind: "tool", cost: 1, costPlus: 0, text: "Draw 2 cards.", textPlus: "Draw 3 cards.", rare: 1, vault: 0, hue: "#9fd86a" },
  { id: "coral", name: "Coral", kind: "climax", cost: 2, costPlus: 2, text: "Grows on Kelp. Yields 3, +2 for each touching Coral.", textPlus: "Grows on Kelp. Yields 4, +2 for each touching Coral.", rare: 2, vault: 20, hue: "#ff8a6a" },
  { id: "cactus", name: "Cactus", kind: "climax", cost: 2, costPlus: 2, text: "Grows on Dune Grass. Yields 6, but only 2 next to water.", textPlus: "Grows on Dune Grass. Yields 8, but only 3 next to water.", rare: 1, vault: 20, hue: "#6fae5a" },
  { id: "fern", name: "Fern", kind: "climax", cost: 2, costPlus: 2, text: "Grows on Moss that touches water. Yields 5.", textPlus: "Grows on Moss that touches water. Yields 7.", rare: 1, vault: 25, hue: "#4caf6e" },
  { id: "burrow", name: "Burrow", kind: "fauna", cost: 1, costPlus: 1, text: "Bare land. Yields 1 for each touching Meadow.", textPlus: "Bare land. Yields 1, +1 for each touching Meadow.", rare: 0, vault: 15, hue: "#b07a4f" },
  { id: "nest", name: "Nest", kind: "fauna", cost: 2, costPlus: 1, text: "Bare land next to a Tree. Yields 1 for each touching Tree. Each season it sows Lichen on a touching bare tile.", textPlus: "Bare land next to a Tree. Yields 1 for each touching Tree. Each season it sows Lichen on a touching bare tile.", rare: 2, vault: 30, hue: "#c9a36a" },
  { id: "shoal", name: "Shoal", kind: "fauna", cost: 1, costPlus: 1, text: "Bare water. Yields 1 for each touching Kelp or Coral.", textPlus: "Bare water. Yields 1, +1 for each touching Kelp or Coral.", rare: 0, vault: 15, hue: "#6ad0e8" },
  { id: "thaw", name: "Thaw", kind: "tool", cost: 1, costPlus: 0, text: "Melts a bare ice tile and the bare ice touching it into water.", textPlus: "Melts a bare ice tile and the bare ice touching it into water.", rare: 1, vault: 15, hue: "#a9e2ff" },
  { id: "ashfall", name: "Ashfall", kind: "tool", cost: 1, costPlus: 1, text: "Turns a bare rock or sand tile into ash. Plants on ash yield +1.", textPlus: "Turns a bare rock or sand tile and the bare rock and sand touching it into ash.", rare: 1, vault: 20, hue: "#7a6f6a" },
  { id: "sunflare", name: "Sunflare", kind: "tool", cost: 0, costPlus: 0, text: "+1 sun this season.", textPlus: "+2 sun this season.", rare: 2, vault: 30, hue: "#ffcf4a" },
  { id: "seedwind", name: "Seed Wind", kind: "tool", cost: 2, costPlus: 2, text: "Sows the right pioneer on 3 random bare tiles.", textPlus: "Sows the right pioneer on 5 random bare tiles.", rare: 2, vault: 40, hue: "#cfe8a0" },
];

const BY_ID = new Map(CARDS.map((c) => [c.id, c]));
export const cardDef = (id: CardId): CardDef => BY_ID.get(id)!;

/** Cards that need a tile picked. Sprout and Sunflare work at once. */
export const targets = (id: CardId): boolean => id !== "sprout" && id !== "sunflare" && id !== "seedwind";

export const WATER_LIFE: ReadonlySet<CardId> = new Set(["algae", "kelp", "coral", "shoal"]);
export const FAUNA: ReadonlySet<CardId> = new Set(["hive", "burrow", "nest", "shoal"]);

// ---- Wonders: passives that last the whole voyage ----

export type WonderId =
  | "can"
  | "acorn"
  | "queen"
  | "sundial"
  | "pouch"
  | "compass"
  | "totem"
  | "glacier"
  | "firefly"
  | "stone"
  | "net"
  | "roots"
  | "chime"
  | "hourglass"
  | "press"
  | "chart"
  | "lantern"
  | "seedbank";

export interface WonderDef {
  id: WonderId;
  name: string;
  text: string;
}

export const WONDERS: readonly WonderDef[] = [
  { id: "can", name: "Watering Can", text: "Algae, Kelp, Coral and Shoals yield +1." },
  { id: "acorn", name: "Old Acorn", text: "Trees cost 1 less sun." },
  { id: "queen", name: "Queen Bee", text: "Blossoms yield +2." },
  { id: "sundial", name: "Sundial", text: "+1 sun in the first season of every world." },
  { id: "pouch", name: "Seed Pouch", text: "Draw 1 more card every season." },
  { id: "compass", name: "Compass Rose", text: "Rewards show 4 cards, routes show 3 worlds." },
  { id: "totem", name: "Rain Totem", text: "Every third season, a bare sand tile next to water turns to water." },
  { id: "glacier", name: "Glacier Heart", text: "Lichen on ice yields +2." },
  { id: "firefly", name: "Firefly Jar", text: "Life from every season +10%." },
  { id: "stone", name: "Mossy Stone", text: "Moss yields +2." },
  { id: "net", name: "Star Net", text: "Meteors no longer destroy life, and each impact gives +15 Life." },
  { id: "roots", name: "Root Web", text: "Each forest of 4 or more touching Trees gives +6 Life every season." },
  { id: "chime", name: "Wind Chime", text: "Each sun left unspent at the end of a season gives +3 Life." },
  { id: "hourglass", name: "Hourglass", text: "+1 season on every world." },
  { id: "press", name: "Pressed Flower", text: "Start every world with an extra Blossom in hand." },
  { id: "chart", name: "Star Chart", text: "+30% Stardust from every world." },
  { id: "lantern", name: "Moth Lantern", text: "Blight never spreads." },
  { id: "seedbank", name: "Seed Bank", text: "The first pioneer you play each season is free." },
];
const W_BY_ID = new Map(WONDERS.map((w) => [w.id, w]));
export const wonderDef = (id: WonderId): WonderDef => W_BY_ID.get(id)!;

// ---- Gardeners ----

export type GardenerId = "wren" | "marlo" | "sabi" | "ivo" | "nyx";

export interface GardenerDef {
  id: GardenerId;
  name: string;
  title: string;
  text: string;
  bag: CardId[];
  /** Achievement that opens this gardener; none means open from the start. */
  feat?: string;
  hue: string;
}

export const GARDENERS: readonly GardenerDef[] = [
  {
    id: "wren",
    name: "Wren",
    title: "the Wanderer",
    text: "A balanced bag. One free reroll on every reward.",
    bag: ["lichen", "lichen", "lichen", "algae", "algae", "dunegrass", "dunegrass", "moss", "moss", "meadow", "spring"],
    hue: "#7bc47f",
  },
  {
    id: "marlo",
    name: "Marlo",
    title: "the Tidekeeper",
    text: "Starts with water life. Algae and Kelp yield +1.",
    bag: ["algae", "algae", "algae", "algae", "kelp", "kelp", "lichen", "lichen", "moss", "spring", "spring"],
    feat: "tide",
    hue: "#4aa8d8",
  },
  {
    id: "sabi",
    name: "Sabi",
    title: "the Dune Sage",
    text: "Starts with desert life and a Cactus. Drought never strikes, +1 sun from season 2, Dune Grass and Cactus yield +2.",
    bag: ["dunegrass", "dunegrass", "dunegrass", "meadow", "cactus", "lichen", "lichen", "lichen", "algae", "moss", "spring"],
    feat: "dune",
    hue: "#d8a64a",
  },
  {
    id: "ivo",
    name: "Ivo",
    title: "the Forester",
    text: "Starts with a Tree. Trees also grow on Lichen and yield +2, and the first Tree each season costs 2 less sun.",
    bag: ["lichen", "lichen", "lichen", "algae", "dunegrass", "moss", "moss", "meadow", "tree", "tree", "spring"],
    feat: "forest",
    hue: "#3f8f4a",
  },
  {
    id: "nyx",
    name: "Nyx",
    title: "the Comet Keeper",
    text: "Meteors fall on every world. Each impact gives +12 Life and 2 more Stardust, and leaves ash.",
    bag: ["lichen", "lichen", "lichen", "lichen", "algae", "algae", "dunegrass", "moss", "moss", "meadow", "compost"],
    feat: "win",
    hue: "#9a7ae8",
  },
];
const G_BY_ID = new Map(GARDENERS.map((g) => [g.id, g]));
export const gardenerDef = (id: GardenerId): GardenerDef => G_BY_ID.get(id) ?? GARDENERS[0]!;

// ---- Worlds ----

export type BiomeId = "green" | "ocean" | "dune" | "glacier" | "ember" | "stone";
export type WildId = "comet" | "blight" | "frost";

export interface BiomeDef {
  id: BiomeId;
  name: string;
  /** Share of each terrain. */
  mix: Readonly<Record<Terrain, number>>;
  /** What makes it hard, as shown on the route card. */
  hazard: string;
  /** Seasons between hazard strikes; 0 for none. */
  every: number;
  sky: number;
}

export const BIOMES: readonly BiomeDef[] = [
  { id: "green", name: "Green World", mix: { water: 0.3, sand: 0.15, rock: 0.42, ice: 0.08, ash: 0.05 }, hazard: "Calm skies", every: 0, sky: 0x10243a },
  { id: "ocean", name: "Ocean World", mix: { water: 0.56, sand: 0.18, rock: 0.2, ice: 0.06, ash: 0 }, hazard: "Calm skies", every: 0, sky: 0x0c2240 },
  { id: "dune", name: "Dune World", mix: { water: 0.14, sand: 0.58, rock: 0.24, ice: 0, ash: 0.04 }, hazard: "Drought dries water into sand", every: 3, sky: 0x2a1c18 },
  { id: "glacier", name: "Glacier World", mix: { water: 0.2, sand: 0.04, rock: 0.3, ice: 0.46, ash: 0 }, hazard: "Frost spreads ice", every: 3, sky: 0x18233a },
  { id: "ember", name: "Ember World", mix: { water: 0.16, sand: 0.14, rock: 0.42, ice: 0, ash: 0.28 }, hazard: "Meteors fall", every: 3, sky: 0x2a1420 },
  { id: "stone", name: "Stone World", mix: { water: 0.16, sand: 0.1, rock: 0.68, ice: 0.06, ash: 0 }, hazard: "Calm skies", every: 0, sky: 0x1c1c2a },
];
const B_BY_ID = new Map(BIOMES.map((b) => [b.id, b]));
export const biomeDef = (id: BiomeId): BiomeDef => B_BY_ID.get(id)!;

export interface WildDef {
  id: WildId;
  name: string;
  biome: BiomeId;
  text: string;
}

export const WILDS: readonly WildDef[] = [
  { id: "comet", name: "Comet Belt", biome: "ember", text: "A meteor is sighted every season." },
  { id: "blight", name: "Blightmoon", biome: "green", text: "Starts with blighted Lichen, and blight spreads every 2 seasons." },
  { id: "frost", name: "Frostfall", biome: "glacier", text: "Frost every 2 seasons and a meteor every 3." },
];
const WILD_BY_ID = new Map(WILDS.map((w) => [w.id, w]));
export const wildDef = (id: WildId): WildDef => WILD_BY_ID.get(id)!;

/** Worlds per system: two worlds of your choosing, then a wild world. */
export const PER_SYSTEM = 3;
export const SYSTEMS = 3;
/** Worlds in a full voyage; past this is the Endless. */
export const VOYAGE = PER_SYSTEM * SYSTEMS;

export const HAND = 5;
export const SUN = 3;
export const SEASONS = 10;
export const WILD_SEASONS = 11;

/** Tiles on a world: planets grow with each system. */
export function tilesFor(stage: number): number {
  const sys = Math.floor(stage / PER_SYSTEM);
  return [46, 58, 72][sys] ?? 84;
}

// ---- Bloom levels ----

export const MAX_BLOOM = 10;

export const BLOOMS: readonly string[] = [
  "The voyage as it comes.",
  "Life targets +10%.",
  "A meteor every 4 seasons on calm worlds.",
  "Waystation prices +25%.",
  "Life targets +10% more.",
  "Blight wakes on every world in season 4.",
  "Wild worlds have 1 season less.",
  "Draw 1 card less every season.",
  "Life targets +15% more.",
  "Hazards strike a season sooner.",
  "Every world has 1 season less.",
];

/** Multiplier on every life target at a Bloom level. */
export function bloomTarget(lv: number): number {
  return 1 + (lv >= 1 ? 0.1 : 0) + (lv >= 4 ? 0.1 : 0) + (lv >= 8 ? 0.15 : 0);
}

// ---- Permanent progress ----

export type ObsId = "pockets" | "dawn" | "summer" | "savings" | "scout" | "luck" | "greenhouse" | "heap" | "magnet";

export interface ObsDef {
  id: ObsId;
  name: string;
  text: string;
  /** Starlight for each level. */
  costs: readonly number[];
}

export const OBSERVATORY: readonly ObsDef[] = [
  { id: "savings", name: "Star Savings", text: "Start every voyage with 8 more Stardust per level.", costs: [15, 25, 40] },
  { id: "heap", name: "Compost Heap", text: "Your starting bag holds a Compost.", costs: [20] },
  { id: "luck", name: "Lucky Stars", text: "One more free reward reroll per world, per level.", costs: [30, 60] },
  { id: "magnet", name: "Shard Magnet", text: "Each meteor impact gives 3 more Stardust.", costs: [25] },
  { id: "dawn", name: "Dawn Light", text: "+1 sun in the first season of every world.", costs: [40] },
  { id: "scout", name: "Scout", text: "Routes show 3 worlds instead of 2.", costs: [35] },
  { id: "summer", name: "Long Summer", text: "+1 season on wild worlds.", costs: [50] },
  { id: "pockets", name: "Deep Pockets", text: "Draw 1 more card every season.", costs: [70] },
  { id: "greenhouse", name: "Greenhouse", text: "Start every voyage by picking 1 of 3 Wonders.", costs: [90] },
];

/** Starlight paid for a voyage: per world bloomed, more at higher Bloom levels, plus a win bonus. */
export function starlightFor(bloomed: number, won: boolean, bloomLv: number, daily: boolean): number {
  const per = 3 + Math.floor(bloomLv / 2);
  return Math.round((bloomed * per + (won ? 20 + bloomLv * 4 : 0)) * (daily ? 1.5 : 1));
}
