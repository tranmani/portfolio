import { Rand } from "../core/rng";
import { MAX_LV, MAX_MODULES, MAX_WEAPONS, MODS, MODULES, WEAPONS, diffMods, moduleDef, weaponDef, type ModId, type ModuleId, type WeaponId } from "./content";
import { riftDef } from "./rifts";
import type { Carry } from "./world";

/**
 * Hangar choices between sectors: upgrade cards, the scrap shop and the
 * boss mods. Works on the Carry, so it never needs a live World.
 */

export type CardKind = "weapon" | "module" | "evo" | "repair" | "scrap";

export interface Card {
  kind: CardKind;
  id: string;
  title: string;
  text: string;
  /** Level after taking it (weapons and modules). */
  lv: number;
}

const lvW = (c: Carry, id: WeaponId) => c.weapons[id] ?? 0;
const lvM = (c: Carry, id: ModuleId) => c.modules[id] ?? 0;

/** Weapons ready to evolve: level 5, holding the paired module, not yet evolved. */
export function evoReady(c: Carry): WeaponId[] {
  return WEAPONS.filter((d) => lvW(c, d.id) >= MAX_LV && lvM(c, d.pair) > 0 && !c.evo.includes(d.id)).map((d) => d.id);
}

/** False for a card that would add a weapon or module past the slot limit (a hangar saved before the limits changed). */
export function slotFits(c: Carry, card: Card): boolean {
  if (card.kind === "weapon") return card.id in c.weapons || Object.keys(c.weapons).length < MAX_WEAPONS;
  if (card.kind === "module") return card.id in c.modules || Object.keys(c.modules).length < MAX_MODULES;
  return true;
}

export function offers(c: Carry, rng: Rand, n: number): Card[] {
  const out: Card[] = [];
  for (const id of evoReady(c)) {
    const d = weaponDef(id);
    out.push({ kind: "evo", id, title: `Evolve: ${d.evo}`, text: d.evoText, lv: MAX_LV });
  }
  const pool: [Card, number][] = [];
  const nW = Object.keys(c.weapons).length;
  const nM = Object.keys(c.modules).length;
  for (const d of WEAPONS) {
    const lv = lvW(c, d.id);
    if (lv >= MAX_LV) continue;
    if (lv === 0 && nW >= MAX_WEAPONS) continue;
    const text = lv === 0 ? `${d.text} Evolves with ${moduleDef(d.pair).name}.` : `Lv${lv + 1}: more DMG${lv + 1 === MAX_LV ? ". Max level: evolves with " + moduleDef(d.pair).name : ""}.`;
    pool.push([{ kind: "weapon", id: d.id, title: lv === 0 ? `New: ${d.name}` : d.name, text, lv: lv + 1 }, lv === 0 ? 1.2 : 2.2]);
  }
  for (const d of MODULES) {
    const lv = lvM(c, d.id);
    if (lv >= MAX_LV) continue;
    if (lv === 0 && nM >= MAX_MODULES) continue;
    // A module that would let a held weapon evolve is offered more often.
    const wanted = WEAPONS.some((wd) => wd.pair === d.id && lvW(c, wd.id) > 0) && lv === 0 ? 2 : 1;
    pool.push([{ kind: "module", id: d.id, title: lv === 0 ? `New: ${d.name}` : d.name, text: d.text, lv: lv + 1 }, 1.4 * wanted]);
  }
  while (out.length < n && pool.length) {
    const pick = rng.weighted(pool.map(([card, w], i) => [i, w] as const));
    out.push(pool[pick]![0]);
    pool.splice(pick, 1);
  }
  if (out.length < n) out.push({ kind: "repair", id: "repair", title: "Field Repair", text: "Restore 40% Max HP.", lv: 0 });
  if (out.length < n) out.push({ kind: "scrap", id: "scrap", title: "Salvage", text: "+40 Scrap.", lv: 0 });
  return out.slice(0, Math.max(n, evoReady(c).length));
}

export function takeCard(c: Carry, card: Card, maxHp: number): void {
  if (card.kind === "weapon") c.weapons[card.id as WeaponId] = card.lv;
  else if (card.kind === "module") c.modules[card.id as ModuleId] = card.lv;
  else if (card.kind === "evo") {
    c.evo.push(card.id as WeaponId);
    c.run.evolved++;
  } else if (card.kind === "repair") c.hp = Math.min(maxHp, c.hp + maxHp * 0.4);
  else c.scrap += 40;
}

export function modOffers(c: Carry, rng: Rand, n = 3): ModId[] {
  const free = MODS.filter((m) => !c.mods.includes(m.id)).map((m) => m.id);
  return rng.shuffle(free).slice(0, n);
}

// ---- Shop ----

export interface ShopItem {
  id: "repair" | "cell" | "pick" | "mod" | "reroll";
  title: string;
  text: string;
  cost: number;
}

export function priceK(c: Carry): number {
  return diffMods(c.diff).price * (c.mods.includes("salvager") ? 0.85 : 1);
}

export function shopItems(c: Carry, bought: { [k: string]: number }, modFor: ModId | null): ShopItem[] {
  const k = priceK(c);
  const s = c.sector;
  const n = (id: string) => bought[id] ?? 0;
  const items: ShopItem[] = [
    { id: "repair", title: "Repair 30%", text: "Restore 30% Max HP.", cost: Math.round((24 + 3 * s) * (1 + 0.5 * n("repair")) * k) },
    { id: "cell", title: "Overdrive Cell", text: "Start the next sector with Overdrive full.", cost: Math.round((30 + 2 * s) * k) },
    { id: "pick", title: "Extra Upgrade", text: "Pick one more upgrade card.", cost: Math.round((60 + 6 * s) * (1 + 0.6 * n("pick")) * k) },
  ];
  if (modFor) {
    const m = MODS.find((x) => x.id === modFor)!;
    items.push({ id: "mod", title: `Mod: ${m.name}`, text: m.text, cost: Math.round((110 + 8 * s) * (1 + n("mod")) * k) });
  }
  return items;
}

/** Free repair at each gate: smaller on high difficulty. */
export function gateRepair(c: Carry, maxHp: number): number {
  const amt = maxHp * 0.1 * diffMods(c.diff).repair * riftDef(c.rift).repair;
  const before = c.hp;
  c.hp = Math.min(maxHp, c.hp + amt);
  return Math.round(c.hp - before);
}
