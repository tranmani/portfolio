import type { Levels, WeaponId } from "./content";

/**
 * The late-game layer: weapon bonds, boss relics and limit breaks.
 *
 * - A bond wakes when two paired weapons both reach level 4, and doubles
 *   when both are evolved. Every weapon sits in exactly two bonds, so the
 *   five weapon slots become a build choice rather than a grab bag.
 * - A relic is picked from three after each boss, one of each kind per run.
 * - An evolved weapon keeps growing with limit-break ranks.
 */

export const BOND_LEVEL = 4;
export const LIMIT_MAX = 10;

export type BondId = "kindle" | "starfall" | "resonance" | "firekite" | "swarmstar" | "moths" | "gale" | "briar";

export interface Bond {
  id: BondId;
  name: string;
  a: WeaponId;
  b: WeaponId;
  text: string;
}

export const BONDS: Bond[] = [
  { id: "kindle", name: "Kindle", a: "flare", b: "embers", text: "Flare pulses set enemies on fire: Burn for 30% of Flare DMG per second, 3s." },
  { id: "starfall", name: "Starfall", a: "arrows", b: "comet", text: "Arrow hits have a 10% chance to call a Falling Star on the target." },
  { id: "resonance", name: "Resonance", a: "bell", b: "thorns", text: "Each Bell wave makes the Thorn Ring spin 2x faster and 40% wider for 2s. Evolved: 3x faster, 80% wider." },
  { id: "firekite", name: "Fire Kite", a: "kite", b: "embers", text: "Boomerangs leave a burning trail." },
  { id: "swarmstar", name: "Swarm Star", a: "comet", b: "fireflies", text: "Falling Star impacts release 2 homing Fireflies." },
  { id: "moths", name: "Lantern Moths", a: "fireflies", b: "flare", text: "Flare pulses release 1 Firefly per 4 enemies hit, up to 3." },
  { id: "gale", name: "Gale Bell", a: "bell", b: "kite", text: "Each Bell wave throws 4 Paper Kites in a ring." },
  { id: "briar", name: "Briar Mark", a: "thorns", b: "arrows", text: "Enemies cut by thorns are marked: Arrows deal 2x DMG to them." },
];

/** 0 when the bond is asleep, 1 when awake, 2 when both weapons are evolved. */
export function bondPower(weapons: Levels, awake: string[], id: BondId): number {
  const b = BONDS.find((x) => x.id === id)!;
  if ((weapons[b.a] ?? 0) < BOND_LEVEL || (weapons[b.b] ?? 0) < BOND_LEVEL) return 0;
  return awake.includes(b.a) && awake.includes(b.b) ? 2 : 1;
}

export function activeBonds(weapons: Levels, awake: string[]): BondId[] {
  return BONDS.filter((b) => bondPower(weapons, awake, b.id) > 0).map((b) => b.id);
}

export function bondsOf(id: WeaponId): Bond[] {
  return BONDS.filter((b) => b.a === id || b.b === id);
}

export type RelicId = "eye" | "fang" | "sickle" | "bloom" | "star" | "glass" | "mirror" | "coin" | "shell" | "lamp";

export interface Relic {
  id: RelicId;
  name: string;
  text: string;
}

export const RELICS: Relic[] = [
  { id: "eye", name: "Hunter's Eye", text: "+12% Crit Chance." },
  { id: "fang", name: "Wolf Fang", text: "+60% Crit DMG." },
  { id: "sickle", name: "Moon Sickle", text: "+30% DMG to enemies under half HP." },
  { id: "bloom", name: "Night Bloom", text: "Lifesteal: heal 1 HP every 8 kills." },
  { id: "star", name: "Star Map", text: "+1 Projectile on every weapon except Lantern Flare and Ember Trail." },
  { id: "glass", name: "Hourglass", text: "-10% Cooldown." },
  { id: "mirror", name: "Moon Mirror", text: "+20% Area." },
  { id: "coin", name: "Lucky Coin", text: "+25% Luck, +5% Crit Chance." },
  { id: "shell", name: "Turtle Shell", text: "+3 Armor, +40 Max HP." },
  { id: "lamp", name: "Ever Lamp", text: "+1 Revive, even on Difficulty 10." },
];

export function relicById(id: string): Relic {
  const r = RELICS.find((x) => x.id === id);
  if (!r) throw new Error(`no relic ${id}`);
  return r;
}

/** DMG and cooldown factors for a weapon's limit-break ranks. */
export function limitDmg(rank: number): number {
  return 1 + 0.1 * rank;
}

export function limitCd(rank: number): number {
  return Math.pow(0.97, rank);
}
