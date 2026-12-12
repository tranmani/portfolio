import { Rand, hashString } from "../core/rng";
import { MODS, SECTORS, isBossSector, moduleDef, type ModId, type ModuleId } from "./content";
import { perkLv } from "./academy";
import { riftDef, riftOffers, type RiftId } from "./rifts";
import { calcStats, type Carry } from "./world";
import { gateRepair, modOffers, offers, priceK, shopItems, slotFits, takeCard, type Card, type ShopItem } from "./upgrades";

/**
 * The hangar between sectors as plain state, so a run can be saved and
 * resumed in the middle of it. Every roll is seeded from the run seed, the
 * sector and a counter, so a resumed hangar shows the same cards.
 */

export type Step = "won" | "mod" | "cards" | "shop";

export interface Hangar {
  step: Step;
  /** Upgrade cards still to pick. */
  picks: number;
  cards: Card[];
  /** Boss reward mods on offer. */
  mods: ModId[];
  bought: { [k: string]: number };
  /** The mod the shop sells, or null. */
  modFor: ModId | null;
  repaired: number;
  /** Card rolls so far. */
  n: number;
  rerolls: number;
}

export const maxHp = (c: Carry): number => calcStats(c).maxHp;

const rand = (c: Carry, tag: string) => new Rand(hashString(`${c.seed}:${c.sector}:${tag}`));

function clampHp(c: Carry): void {
  c.hp = Math.max(1, Math.min(maxHp(c), c.hp));
}

/** Opens the hangar after sector c.sector: free repair, boss rewards, the first cards. */
export function openHangar(c: Carry, cores: number): Hangar {
  const max = maxHp(c);
  const before = c.hp;
  gateRepair(c, max);
  const boss = isBossSector(c.sector);
  if (boss) c.hp = Math.min(max, c.hp + max * 0.25);
  const mods = boss ? modOffers(c, rand(c, "mod")) : [];
  const pool = MODS.filter((m) => !c.mods.includes(m.id) && !mods.includes(m.id));
  const modFor = c.sector >= 4 && pool.length ? rand(c, "shop").pick(pool).id : null;
  const h: Hangar = {
    step: "cards",
    picks: 1 + cores + riftDef(c.rift).picks,
    cards: [],
    mods,
    bought: {},
    modFor,
    repaired: Math.round(c.hp - before),
    n: 0,
    rerolls: 0,
  };
  if (c.sector === SECTORS) h.step = "won";
  else next(c, h);
  return h;
}

/** Moves on from the win screen into the Endless hangar. */
export function goEndless(c: Carry, h: Hangar): void {
  if (h.step === "won") next(c, h);
}

function next(c: Carry, h: Hangar): void {
  if (h.mods.length) h.step = "mod";
  else if (h.picks > 0) {
    h.step = "cards";
    roll(c, h);
  } else h.step = "shop";
}

/**
 * A hangar saved before the slot limits changed can hold offers for a fourth weapon or module.
 * Those cards are dropped, and if that leaves the earned pick with nothing, a fresh free offer is rolled.
 */
export function fitOffers(c: Carry, h: Hangar): void {
  const before = h.cards.length;
  h.cards = h.cards.filter((card) => slotFits(c, card));
  // Saved module cards show today's numbers, not the ones they were offered with.
  for (const card of h.cards) if (card.kind === "module") card.text = moduleDef(card.id as ModuleId).text;
  if (h.step === "cards" && before > 0 && h.cards.length === 0) roll(c, h);
}

function roll(c: Carry, h: Hangar): void {
  h.cards = offers(c, rand(c, `card${h.n++}`), c.mods.includes("lucky") ? 4 : 3);
}

export function pickMod(c: Carry, h: Hangar, id: ModId | null): void {
  if (h.step !== "mod") return;
  if (id && h.mods.includes(id) && !c.mods.includes(id)) c.mods.push(id);
  h.mods = [];
  clampHp(c);
  next(c, h);
}

export function pickCard(c: Carry, h: Hangar, i: number): Card | null {
  const card = h.cards[i];
  if (h.step !== "cards" || !card) return null;
  takeCard(c, card, maxHp(c));
  clampHp(c);
  h.picks--;
  next(c, h);
  return card;
}

/** Skipping a pick pays scrap instead. */
export const SKIP_SCRAP = 20;

export function skipCard(c: Carry, h: Hangar): void {
  if (h.step !== "cards") return;
  c.scrap += SKIP_SCRAP;
  h.picks--;
  next(c, h);
}

export function rerollCost(c: Carry, h: Hangar): number {
  if (h.rerolls === 0 && perkLv(c.perk, "reroll") > 0) return 0;
  return Math.round((12 + 2 * c.sector) * (1 + h.rerolls) * priceK(c));
}

export function reroll(c: Carry, h: Hangar): boolean {
  const cost = rerollCost(c, h);
  if (h.step !== "cards" || c.scrap < cost) return false;
  c.scrap -= cost;
  h.rerolls++;
  roll(c, h);
  return true;
}

export function shop(c: Carry, h: Hangar): ShopItem[] {
  return shopItems(c, h.bought, h.modFor).filter((i) => !(i.id === "cell" && c.od >= 100) && !(i.id === "repair" && c.hp >= maxHp(c)));
}

export function buy(c: Carry, h: Hangar, id: ShopItem["id"]): boolean {
  const item = shop(c, h).find((x) => x.id === id);
  if (h.step !== "shop" || !item || c.scrap < item.cost) return false;
  c.scrap -= item.cost;
  h.bought[id] = (h.bought[id] ?? 0) + 1;
  const max = maxHp(c);
  if (id === "repair") c.hp = Math.min(max, c.hp + max * 0.3);
  else if (id === "cell") c.od = 100;
  else if (id === "pick") {
    h.picks++;
    next(c, h);
  } else if (id === "mod" && h.modFor) {
    c.mods.push(h.modFor);
    h.modFor = null;
    clampHp(c);
  }
  return true;
}

/** Rift routes on offer for the next sector (none before a boss). */
export function routes(c: Carry): RiftId[] {
  return riftOffers(c.seed, c.sector, perkLv(c.perk, "nav") > 0 ? 3 : 2);
}

/** Leaves the hangar on a route: the carry now starts the next sector. */
export function launch(c: Carry, rift: RiftId | null = null): void {
  const ok = routes(c);
  c.rift = rift && ok.includes(rift) ? rift : null;
  c.sector++;
  clampHp(c);
}
