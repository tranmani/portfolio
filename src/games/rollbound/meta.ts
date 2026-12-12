/**
 * Rollbound's permanent progression rules: the talent tree, what a run pays in
 * Soul Shards and how owned ranks change a fresh run. Pure, so the tests and
 * the balance bot can use it; talents.ts stores ranks and draws the screens.
 */
import { ACTS, CHARMS, POTIONS } from "./content";
import { potionSlots, withRng, type Run } from "./logic";

export interface Talent {
  id: string;
  name: string;
  /** What one rank gives. */
  text: string;
  /** Cost of each rank in turn; its length is the top rank. */
  costs: number[];
}

export const TALENTS: Talent[] = [
  { id: "vit", name: "Vitality", text: "+5 max HP", costs: [20, 35, 55, 80, 110] },
  { id: "crit", name: "Precision", text: "+2% Crit chance", costs: [25, 40, 60, 85, 115] },
  { id: "gold", name: "Wealth", text: "+10 starting gold", costs: [15, 30, 50] },
  { id: "ward", name: "Ward", text: "+3 Armor on your first turn of each battle", costs: [30, 55, 90] },
  { id: "quick", name: "Quick Hands", text: "+1 reroll on your first turn of each battle", costs: [60, 140] },
  { id: "haggle", name: "Haggler", text: "-5% shop prices", costs: [25, 45, 70] },
  { id: "satchel", name: "Satchel", text: "Start with a random potion", costs: [40, 90] },
  { id: "relic", name: "Heirloom", text: "Start with a random common relic", costs: [200] },
];

/** Soul Shards a finished run pays: rooms, kills and bosses, more at higher Ascension. */
export function shardsFor(r: Run): number {
  const endless = r.endless ? Math.max(0, r.act - ACTS + 1) : 0;
  // The room a run dies in was entered, not cleared, so it pays nothing.
  const cleared = r.phase === "dead" ? Math.max(0, r.floors - 1) : r.floors;
  const raw = cleared + 2 * r.kills + 25 * r.bosses + 15 * endless;
  return Math.round(raw * (1 + 0.15 * r.peril));
}

/** Applies every owned talent to a fresh run. The Daily skips this so its board stays fair. */
export function applyTalents(r: Run, rank: (id: string) => number): void {
  const vit = rank("vit");
  r.max += 5 * vit;
  r.hp = r.max;
  r.crit += 0.02 * rank("crit");
  r.gold += 10 * rank("gold");
  const ward = rank("ward");
  const quick = rank("quick");
  const haggle = rank("haggle");
  if (ward || quick || haggle) r.perks = { ward, quick, haggle };
  withRng(r, (g) => {
    for (let i = rank("satchel"); i > 0 && r.potions.length < potionSlots(r); i--) r.potions.push(g.pick(POTIONS).id);
    if (rank("relic")) {
      const pool = CHARMS.filter((c) => !c.rare && !r.charms.includes(c.id) && c.id !== "glass");
      if (pool.length) r.charms.push(g.pick(pool).id);
    }
  });
}
