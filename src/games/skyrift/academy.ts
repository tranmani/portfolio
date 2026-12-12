import { SECTORS } from "./content";
import type { Carry } from "./world";

/**
 * The Academy: permanent upgrades bought with Flux, which every run earns.
 * Pure (no DOM, no storage), so the rules can be tested. A run copies the
 * ranks into Carry.perk when it starts, so buying mid-run changes nothing
 * and a resumed run keeps the ranks it began with.
 */

export type TalentId = "hull" | "armor" | "dmg" | "crit" | "salvage" | "funds" | "odstart" | "nav" | "reroll" | "ems";

export interface Talent {
  id: TalentId;
  name: string;
  /** Effect of one rank. */
  text: string;
  /** Cost of each rank in turn; its length is the top rank. */
  costs: number[];
}

const ramp = (base: number, n: number) => Array.from({ length: n }, (_, i) => base * (i + 1));

export const TALENTS: Talent[] = [
  { id: "hull", name: "Reinforced Hull", text: "+8 Max HP", costs: ramp(30, 5) },
  { id: "armor", name: "Ablative Armor", text: "+1 Armor", costs: ramp(60, 3) },
  { id: "dmg", name: "Hot Barrels", text: "+4% DMG", costs: ramp(35, 5) },
  { id: "crit", name: "Targeting Suite", text: "+2% Crit", costs: ramp(35, 5) },
  { id: "salvage", name: "Salvage Rights", text: "+10% Scrap", costs: ramp(40, 3) },
  { id: "funds", name: "Launch Funds", text: "Start with +30 Scrap", costs: ramp(30, 3) },
  { id: "odstart", name: "Charged Cells", text: "Start with +25% Overdrive", costs: ramp(45, 2) },
  { id: "nav", name: "Navigator", text: "Three rift routes to pick from, not two", costs: [150] },
  { id: "reroll", name: "Quartermaster", text: "First card reroll in each hangar is free", costs: [180] },
  { id: "ems", name: "Emergency Repair", text: "Once a run, at 25% HP, restore 40% Max HP", costs: [220] },
];

export type Perk = Partial<Record<TalentId, number>>;

export const perkLv = (p: Perk | undefined, id: TalentId): number => p?.[id] ?? 0;

/** The ranks a new run starts with, read from the stored ranks. */
export function perkOf(rank: (id: TalentId) => number): Perk {
  const p: Perk = {};
  for (const t of TALENTS) {
    const n = Math.max(0, Math.min(t.costs.length, Math.floor(rank(t.id))));
    if (n) p[t.id] = n;
  }
  return p;
}

/** Applies the start-of-run talents to a fresh carry. */
export function applyPerk(c: Carry, p: Perk): void {
  c.perk = { ...p };
  c.scrap += 30 * perkLv(p, "funds");
  c.od = Math.min(100, c.od + 25 * perkLv(p, "odstart"));
}

/**
 * Flux paid for a finished run: one per sector cleared, one per ten kills,
 * 20 per boss and 10 more per Endless sector, scaled up by difficulty.
 */
export function fluxFor(c: Carry, cleared: number): number {
  const endless = Math.max(0, cleared - SECTORS);
  const raw = cleared + Math.floor(c.run.kills / 10) + 20 * c.run.bosses + 10 * endless;
  return Math.round(raw * (1 + 0.15 * c.diff));
}
