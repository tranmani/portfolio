import {
  BIOMES,
  CARDS,
  PER_SYSTEM,
  SEASONS,
  VOYAGE,
  WILDS,
  WILD_SEASONS,
  WONDERS,
  biomeDef,
  bloomTarget,
  cardDef,
  gardenerDef,
  tilesFor,
  type BiomeId,
  type CardId,
  type GardenerId,
  type ObsId,
  type WildId,
  type WonderId,
} from "./content";
import { shapeFor, terrainFor } from "./planet";
import { fxQueue, has, openSeason, rand, scoreMult, seasonsLeft, track } from "./rules";
import type { Card, Offer, Route, RouteTag, ShopItem, Step, Voyage, World } from "./state";

/**
 * The voyage around the worlds: what comes between them (rewards, Wonders,
 * the Waystation, the route) and how each world is made. Like rules.ts it is
 * plain data in, plain data out, and every random draw goes through the
 * voyage's saved generator.
 */

/** Life target of the first world; each world after it asks for GROWTH times more. Tuned with the bot. */
export const TARGET_BASE = 62;
export const GROWTH = 1.27;
/** A daily voyage is one system long. */
export const DAILY_WORLDS = PER_SYSTEM;

export interface Setup {
  mode: string;
  seed: number;
  gardener: GardenerId;
  bloomLv: number;
  obs: Partial<Record<ObsId, number>>;
  vault: CardId[];
}

export function newVoyage(s: Setup): Voyage {
  const g = gardenerDef(s.gardener);
  const bag: Card[] = g.bag.map((id) => ({ id, plus: false }));
  if (s.obs.heap) bag.push({ id: "compost", plus: false });
  const v: Voyage = {
    v: 1,
    mode: s.mode,
    seed: s.seed,
    rng: s.seed >>> 0,
    gardener: g.id,
    bloomLv: s.bloomLv,
    obs: { ...s.obs },
    vault: s.vault.slice(),
    stage: 0,
    step: "world",
    queue: [],
    back: null,
    world: null,
    next: null,
    bag,
    draw: [],
    hand: [],
    discard: [],
    sun: 0,
    treeUsed: false,
    pioneerUsed: false,
    wonders: [],
    dust: 8 * (s.obs.savings ?? 0),
    score: 0,
    bloomed: 0,
    endless: false,
    offer: null,
    best: { forest: 0, water: 0, reef: 0, blossom: 0, season: 0, fastest: 0, dune: 0, comets: 0 },
    seconds: 0,
  };
  const first: BiomeId = rand(v, (r) => r.pick<BiomeId>(["green", "ocean", "stone"]));
  v.next = { biome: first, tag: "dust" };
  if (s.obs.greenhouse) {
    v.step = "greenhouse";
    v.offer = blankOffer(v);
    v.offer.wonders = wonderChoice(v, 3);
  } else {
    startWorld(v);
  }
  return v;
}

const blankOffer = (v: Voyage): Offer => ({ cards: [], wonders: [], routes: [], shop: [], free: (v.gardener === "wren" ? 1 : 0) + (v.obs.luck ?? 0) });

/** Worlds in this voyage before it is won; Infinity once in the Endless. */
export const lastWorld = (v: Voyage): number => (v.mode === "daily" ? DAILY_WORLDS : VOYAGE);

/** Position in the system: 0 and 1 are worlds you route to, 2 is the wild world. */
export const posOf = (stage: number): number => stage % PER_SYSTEM;
export const isWildStage = (stage: number): boolean => posOf(stage) === PER_SYSTEM - 1;

export function wildFor(stage: number): WildId {
  return WILDS[Math.floor(stage / PER_SYSTEM) % WILDS.length]!.id;
}

export function targetFor(v: Voyage, stage: number, tag: RouteTag | null): number {
  let t = TARGET_BASE * Math.pow(GROWTH, stage);
  if (isWildStage(stage)) t *= 1.15;
  if (tag === "heavy") t *= 1.2;
  if (stage >= VOYAGE) t *= 1 + (stage - VOYAGE) * 0.03;
  return Math.round((t * bloomTarget(v.bloomLv)) / 5) * 5;
}

export function seasonsFor(v: Voyage, stage: number): number {
  const wild = isWildStage(stage);
  let s = wild ? WILD_SEASONS : SEASONS;
  if (has(v, "hourglass")) s++;
  if (wild && v.obs.summer) s++;
  if (wild && v.bloomLv >= 6) s--;
  if (v.bloomLv >= 10) s--;
  return s;
}

export function makeWorld(v: Voyage, stage: number, route: Route | null): World {
  const wild = isWildStage(stage) ? wildFor(stage) : null;
  const biome: BiomeId = wild ? WILDS.find((w) => w.id === wild)!.biome : (route?.biome ?? "green");
  const seed = rand(v, (r) => r.int(1, 0x7fffffff));
  const n = tilesFor(stage);
  const terrain = terrainFor(shapeFor(seed, n), biomeDef(biome), seed);
  const tag = wild ? null : (route?.tag ?? null);
  const w: World = {
    seed,
    n,
    biome,
    wild,
    tag,
    terrain,
    life: new Array(n).fill(null),
    season: 1,
    seasons: seasonsFor(v, stage),
    target: targetFor(v, stage, tag),
    total: 0,
    meteors: [],
    gained: [],
    shards: 0,
    bloomed: false,
    failed: false,
  };
  if (wild === "blight") {
    // Blightmoon starts with sick Lichen scattered on bare ground.
    const ground = [...Array(n).keys()].filter((i) => terrain[i] === "rock" || terrain[i] === "ash" || terrain[i] === "ice");
    for (const i of rand(v, (r) => r.shuffle(ground)).slice(0, 3)) w.life[i] = { id: "lichen", plus: false, blight: true };
  }
  return w;
}

/** Deals the next world from v.next and the stage counter. */
export function startWorld(v: Voyage): void {
  v.world = makeWorld(v, v.stage, v.next);
  v.next = null;
  v.offer = null;
  v.step = "world";
  v.queue = [];
  v.hand = [];
  v.discard = [];
  v.held = [];
  v.draw = rand(v, (r) => r.shuffle([...v.bag.keys()]));
  openSeason(v);
}

/** Stardust paid for blooming the current world. */
export function dustFor(v: Voyage, w: World): number {
  let d = 6 + Math.floor(v.stage / PER_SYSTEM) * 2 + seasonsLeft(w) * 2 + w.shards;
  if (w.tag === "dust") d += 12;
  if (w.wild) d += 6;
  if (has(v, "chart")) d = Math.round(d * 1.3);
  return d;
}

/** Score bonus for blooming early: each unused season is 8% of the target. */
export const earlyBonus = (w: World): number => Math.round(seasonsLeft(w) * 0.08 * w.target);

/**
 * Settles a finished world: pays the bloom, then lines up the steps before the
 * next world. Called once the player has seen the bloom or the failure.
 */
export function settle(v: Voyage): void {
  const w = v.world;
  if (!w || v.step !== "world") return;
  if (w.failed) {
    v.step = "lost";
    return;
  }
  if (!w.bloomed) return;
  v.bloomed++;
  v.score += Math.round(earlyBonus(w) * scoreMult(v));
  v.dust += dustFor(v, w);
  const used = w.season;
  v.best.fastest = v.best.fastest ? Math.min(v.best.fastest, used) : used;
  if (w.biome === "dune") v.best.dune++;
  track(v);

  const pos = posOf(v.stage);
  const done = v.stage + 1 >= lastWorld(v) && !v.endless;
  const q: Step[] = [];
  if (w.wild || w.tag === "heavy") q.push("wonder");
  if (w.tag === "forge") q.push("forge");
  // A bag already at its smallest has nothing to give up.
  if (w.tag === "trim" && v.bag.length > MIN_BAG) q.push("trim");
  if (!done) {
    q.push("reward");
    if (pos >= 1) q.push("shop");
    if (pos !== 1) q.push("route");
  }
  if (done) q.push("won");
  v.queue = q;
  advance(v);
}

/** Moves to the next queued step, or into the next world when none is left. */
export function advance(v: Voyage): void {
  const s = v.queue.shift();
  if (!s) {
    v.stage++;
    // The wild world needs no route; every other world comes from the route picked.
    if (!v.next) v.next = { biome: "green", tag: "dust" };
    startWorld(v);
    return;
  }
  v.step = s;
  v.offer = blankOffer(v);
  const w = v.world!;
  switch (s) {
    case "reward":
      v.offer.cards = cardChoice(v, has(v, "compass") ? 4 : 3, w.tag === "rare");
      break;
    case "wonder":
      v.offer.wonders = wonderChoice(v, 3);
      if (!v.offer.wonders.length) advance(v);
      break;
    case "shop":
      v.offer.shop = shopStock(v);
      break;
    case "route":
      v.offer.routes = routeChoice(v, has(v, "compass") || v.obs.scout ? 3 : 2);
      break;
    default:
      break;
  }
}

/** Cards this voyage can find: the starter cards plus the ones open in the Seed Vault. */
export function pool(v: Voyage): CardId[] {
  return CARDS.filter((c) => c.vault === 0 || v.vault.includes(c.id)).map((c) => c.id);
}

function cardChoice(v: Voyage, k: number, rare: boolean): Card[] {
  return rand(v, (r) => {
    const ids = pool(v);
    const out: Card[] = [];
    for (let n = 0; n < k * 6 && out.length < k; n++) {
      const id = r.weighted(ids.map((x) => [x, rarityWeight(cardDef(x).rare, rare)] as const));
      if (out.some((c) => c.id === id)) continue;
      // Later systems sometimes offer cards already upgraded.
      out.push({ id, plus: r.chance(Math.min(0.35, v.stage * 0.04)) });
    }
    return out;
  });
}

const rarityWeight = (rare: 0 | 1 | 2, boost: boolean): number => (boost ? [1, 5, 6] : [7, 4, 1.4])[rare]!;

export function wonderChoice(v: Voyage, k: number): WonderId[] {
  const free = WONDERS.map((w) => w.id).filter((id) => !v.wonders.includes(id));
  return rand(v, (r) => r.shuffle(free).slice(0, k));
}

function routeChoice(v: Voyage, k: number): Route[] {
  return rand(v, (r) => {
    const biomes = r.shuffle(BIOMES.map((b) => b.id)).slice(0, k);
    const tags: RouteTag[] = r.shuffle<RouteTag>(["dust", "rare", "forge", "trim", "heavy"]);
    return biomes.map((biome, i) => ({ biome, tag: tags[i % tags.length]! }));
  });
}

export const priceMult = (v: Voyage): number => (v.bloomLv >= 3 ? 1.25 : 1);

function shopStock(v: Voyage): ShopItem[] {
  const m = priceMult(v);
  const cards = cardChoice(v, 3, false).map<ShopItem>((card) => ({ kind: "card", card, price: Math.round(([6, 9, 12][cardDef(card.id).rare]! + (card.plus ? 3 : 0)) * m), sold: false }));
  const wonders = wonderChoice(v, 2).map<ShopItem>((wonder) => ({ kind: "wonder", wonder, price: Math.round(rand(v, (r) => r.int(16, 20)) * m), sold: false }));
  return [...cards, ...wonders, { kind: "forge", price: Math.round(8 * m), sold: false }, { kind: "trim", price: Math.round(6 * m), sold: false }];
}

// ---- Player choices between worlds ----

export function takeCard(v: Voyage, i: number): boolean {
  if (v.step !== "reward" || !v.offer) return false;
  const c = v.offer.cards[i];
  if (!c) return false;
  v.bag.push({ id: c.id, plus: c.plus });
  advance(v);
  return true;
}

export function skipCard(v: Voyage): void {
  if (v.step !== "reward") return;
  v.dust += 5;
  advance(v);
}

export const REROLL_PRICE = 3;

export function reroll(v: Voyage): boolean {
  const o = v.offer;
  if (!o || (v.step !== "reward" && v.step !== "shop")) return false;
  if (o.free > 0) o.free--;
  else if (v.dust >= REROLL_PRICE) v.dust -= REROLL_PRICE;
  else return false;
  if (v.step === "reward") o.cards = cardChoice(v, has(v, "compass") ? 4 : 3, v.world?.tag === "rare");
  else {
    const keep = o.shop.filter((s) => s.kind === "forge" || s.kind === "trim");
    o.shop = [...shopStock(v).filter((s) => s.kind !== "forge" && s.kind !== "trim"), ...keep];
  }
  return true;
}

export function takeWonder(v: Voyage, i: number): boolean {
  if ((v.step !== "wonder" && v.step !== "greenhouse") || !v.offer) return false;
  const id = v.offer.wonders[i];
  if (!id || v.wonders.includes(id)) return false;
  v.wonders.push(id);
  if (v.step === "greenhouse") startWorld(v);
  else advance(v);
  return true;
}

export function skipWonder(v: Voyage): void {
  if (v.step === "greenhouse") startWorld(v);
  else if (v.step === "wonder") advance(v);
}

export function buy(v: Voyage, i: number): boolean {
  const o = v.offer;
  if (v.step !== "shop" || !o) return false;
  const it = o.shop[i];
  if (!it || it.sold || v.dust < it.price) return false;
  if (it.kind === "trim" && v.bag.length <= MIN_BAG) return false;
  if (it.kind === "forge" && !v.bag.some((c) => !c.plus)) return false;
  if (it.kind === "wonder" && v.wonders.includes(it.wonder!)) return false;
  if (it.kind === "forge" || it.kind === "trim") {
    // Paid for when a card is chosen: backing out of the picker costs nothing.
    v.back = "shop";
    v.buying = i;
    v.step = it.kind;
    return true;
  }
  v.dust -= it.price;
  it.sold = true;
  if (it.kind === "card") v.bag.push({ ...it.card! });
  else v.wonders.push(it.wonder!);
  return true;
}

/** Charges the Waystation forge or trim being used, if any. False if it can no longer be paid. */
function payTool(v: Voyage): boolean {
  const it = v.buying == null ? null : v.offer?.shop[v.buying];
  if (!it) return true;
  if (it.sold || v.dust < it.price) return false;
  v.dust -= it.price;
  it.sold = true;
  return true;
}

export const MIN_BAG = 6;

/** Upgrades bag card i (the forge step). */
export function forge(v: Voyage, i: number): boolean {
  if (v.step !== "forge") return false;
  const c = v.bag[i];
  if (!c || c.plus || !payTool(v)) return false;
  c.plus = true;
  leaveTool(v);
  return true;
}

/** Removes bag card i (the trim step). */
export function trim(v: Voyage, i: number): boolean {
  if (v.step !== "trim" || v.bag.length <= MIN_BAG || !v.bag[i] || !payTool(v)) return false;
  v.bag.splice(i, 1);
  leaveTool(v);
  return true;
}

export function skipTool(v: Voyage): void {
  if (v.step === "forge" || v.step === "trim") leaveTool(v);
}

function leaveTool(v: Voyage): void {
  v.buying = null;
  if (v.back) {
    v.step = v.back;
    v.back = null;
  } else advance(v);
}

export function leaveShop(v: Voyage): void {
  if (v.step === "shop") advance(v);
}

export function pickRoute(v: Voyage, i: number): boolean {
  if (v.step !== "route" || !v.offer) return false;
  const r = v.offer.routes[i];
  if (!r) return false;
  v.next = { ...r };
  advance(v);
  return true;
}

/** After the final world: sail on into the Endless. */
export function goEndless(v: Voyage): void {
  if (v.step !== "won") return;
  v.endless = true;
  v.queue = ["wonder", "reward", "shop", "route"];
  advance(v);
}

export const over = (v: Voyage): boolean => v.step === "lost" || (v.step === "won" && !v.endless);

/** Route card text. */
export function tagText(tag: RouteTag): string {
  switch (tag) {
    case "dust":
      return "+12 Stardust";
    case "rare":
      return "Rare seeds as the reward";
    case "forge":
      return "Upgrade a card";
    case "trim":
      return "Remove a card";
    case "heavy":
      return "Target +20%, wins a Wonder";
  }
}

/** Short title of a stage, such as "System 2 · World 1". */
export function stageName(v: Voyage, stage = v.stage): string {
  if (stage >= VOYAGE) return `Endless ${stage - VOYAGE + 1}`;
  return `System ${Math.floor(stage / PER_SYSTEM) + 1} · ${isWildStage(stage) ? "Wild world" : `World ${posOf(stage) + 1}`}`;
}

/** Clears effects left from a previous voyage. */
export function resetFx(): void {
  fxQueue.length = 0;
}
