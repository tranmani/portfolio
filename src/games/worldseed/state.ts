import type { BiomeId, CardId, GardenerId, ObsId, Terrain, WildId, WonderId } from "./content";

/** A card in the bag. Temp cards (from Pressed Flower) leave at the end of the world. */
export interface Card {
  id: CardId;
  plus: boolean;
  temp?: boolean;
}

/** Life on a tile. */
export interface Piece {
  id: CardId;
  plus: boolean;
  blight: boolean;
}

export interface Meteor {
  cell: number;
  /** Seasons until it lands; it lands at the end of the season it reaches 0 in. */
  in: number;
}

/** Extra reward a world on the route promises. "heavy" raises the target and pays a Wonder. */
export type RouteTag = "dust" | "rare" | "forge" | "trim" | "heavy";

export interface Route {
  biome: BiomeId;
  tag: RouteTag;
}

export interface World {
  seed: number;
  n: number;
  biome: BiomeId;
  wild: WildId | null;
  tag: RouteTag | null;
  terrain: Terrain[];
  life: (Piece | null)[];
  /** 1-based; the season being played. */
  season: number;
  seasons: number;
  target: number;
  /** Life gathered on this world so far. */
  total: number;
  /** Life when the current season opened, so Life from cards played in it counts toward the season's record. */
  startTotal?: number;
  meteors: Meteor[];
  /** Life gathered at the end of each season, for the bars on the result card. */
  gained: number[];
  /** Stardust from meteor shards on this world. */
  shards: number;
  bloomed: boolean;
  failed: boolean;
}

export type Step = "greenhouse" | "world" | "reward" | "wonder" | "forge" | "trim" | "shop" | "route" | "won" | "lost";

export interface ShopItem {
  kind: "card" | "wonder" | "forge" | "trim";
  card?: Card;
  wonder?: WonderId;
  price: number;
  sold: boolean;
}

export interface Offer {
  cards: Card[];
  wonders: WonderId[];
  routes: Route[];
  shop: ShopItem[];
  /** Free rerolls left on this offer. */
  free: number;
}

/** Best moments of the voyage, for achievements and the result card. */
export interface Best {
  forest: number;
  water: number;
  reef: number;
  blossom: number;
  season: number;
  /** Fewest seasons used to bloom a world; 0 until one blooms. */
  fastest: number;
  dune: number;
  comets: number;
}

export interface Voyage {
  v: 1;
  mode: string;
  seed: number;
  rng: number;
  gardener: GardenerId;
  bloomLv: number;
  /** Observatory levels when the voyage began, so buying more later does not change a run in progress. */
  obs: Partial<Record<ObsId, number>>;
  /** Seed Vault cards open when it began. */
  vault: CardId[];
  /** Index of the current or last world, from 0. */
  stage: number;
  step: Step;
  /** Steps still to show before the next world. */
  queue: Step[];
  /** Where a forge or trim bought at the Waystation returns to. */
  back: Step | null;
  /** Waystation item being used by that forge or trim: charged only once a card is chosen. */
  buying?: number | null;
  world: World | null;
  next: Route | null;
  bag: Card[];
  draw: number[];
  hand: number[];
  discard: number[];
  /** Sprout, Sunflare and Compost+ played this season: kept out of reshuffles until the season ends, so they cannot loop. */
  held?: number[];
  sun: number;
  /** Season flags: Ivo's cheap Tree and the Seed Bank's free pioneer are used. */
  treeUsed: boolean;
  pioneerUsed: boolean;
  wonders: WonderId[];
  dust: number;
  score: number;
  bloomed: number;
  endless: boolean;
  offer: Offer | null;
  best: Best;
  /** Seconds of play, for the lifetime stats. */
  seconds: number;
}

export type FxKind = "plant" | "grow" | "clear" | "terrain" | "yield" | "impact" | "warn" | "frost" | "drought" | "blight" | "sow" | "bloom" | "fail" | "draw" | "life";

export interface Fx {
  k: FxKind;
  cell: number;
  v: number;
}
