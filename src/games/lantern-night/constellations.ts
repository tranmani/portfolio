import { BONDS, bondPower, type Bond, type BondId } from "./bonds";
import type { World } from "./world";

/**
 * Constellations (rules generation 8): once a bond's two weapons are both evolved,
 * the next boss chest offers to fuse them. The fused pair counts as one weapon,
 * so a weapon slot opens, and both of its weapons hit harder. A run fuses at most
 * one pair. Saying no keeps the pair apart; the next boss chest asks again.
 *
 * Nothing here uses random numbers: the offer lists every eligible bond in the
 * fixed bond order, and the player's pick is the only input.
 */

export const STAR_GEN = 8;
/** Damage of both fused weapons, against their unfused damage. */
export const STAR_DMG = 1.25;

/** Bonds whose two weapons are both evolved: the pairs a constellation could fuse. */
export function starBonds(w: World): BondId[] {
  return BONDS.filter((b) => bondPower(w.weapons, w.awake, b.id) === 2).map((b) => b.id);
}

/** The fused bond, when the run has one. */
export function starOf(w: World): Bond | undefined {
  return w.star ? BONDS.find((b) => b.id === w.star) : undefined;
}

/** True when this weapon is one of the fused pair. */
export function inStar(w: World, id: string): boolean {
  const b = starOf(w);
  return !!b && (b.a === id || b.b === id);
}

/** Weapon slots the constellation gives back: the fused pair fills one slot, not two. */
export function starSlots(w: World): number {
  return starOf(w) ? 1 : 0;
}

/** Weapon slots in use: each weapon owned, with the fused pair counted once. */
export function weaponSlots(w: World): number {
  return Object.values(w.weapons).filter((l) => (l ?? 0) > 0).length - starSlots(w);
}

/**
 * Called when a boss chest opens: offers the eligible pairs, if the run has not fused one yet.
 * Two boss chests can open in one step before the player answers; the offer then lists every
 * pair eligible after both, so a pair the second chest completed is not lost.
 */
export function offerStars(w: World): void {
  if (w.gen < STAR_GEN || w.star) return;
  const list = starBonds(w);
  if (list.length) w.starOffer = list;
}

/** The player's answer: a bond from the offer fuses it, null keeps the weapons apart. */
export function takeStar(w: World, id: string | null): void {
  const offer = w.starOffer ?? [];
  w.starOffer = [];
  if (id === null || w.star || !offer.includes(id) || !starBonds(w).includes(id as BondId)) return;
  w.star = id;
}

/** A boss choice is waiting: a constellation to fuse, or a relic to pick. */
export function bossOwed(w: World): boolean {
  return (w.starOffer?.length ?? 0) > 0 || w.relicOffer.length > 0;
}
