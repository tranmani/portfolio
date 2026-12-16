import { DAWN } from "./content";
import { nightDef } from "./nights";
import type { World } from "./world";

/**
 * The numbers of the Night rules (hazards.ts steps them) and the parts other
 * modules read each frame. It imports nothing that steps the world, so spawn.ts
 * and sim.ts can read it without an import cycle.
 */

export const ASH = {
  /** The first fall, in seconds. */
  first: 45,
  /** Seconds between falls at the start of the night, and at the dawn. */
  slow: 6,
  fast: 3.5,
  r: 48,
  /** Seconds of warning before it lands. */
  tele: 1.4,
  /** How far from the keeper it lands. */
  near: 30,
  far: 100,
  /** Damage to the keeper at the start of the night and at the dawn, before the moon and the Night. */
  dmg0: 8,
  dmg1: 16,
  /** Share of a shadow's health it burns away. */
  burn: 0.35,
  /** Falls come this much further apart during a boss fight. */
  duel: 1.5,
} as const;

export const TOLL = { first: 60, every: 75, len: 8, rush: 3, cap: 1.25 } as const;

export const FADE = { perSec: 0.6 / DAWN, perBoss: 0.2, max: 0.45 } as const;

/** The spawn rate and the crowd cap while the bell tolls. */
export const tollMods = (w: World): { rate: number; cap: number } => (w.toll ? { rate: TOLL.rush, cap: TOLL.cap } : { rate: 1, cap: 1 });

/** How much of the light the Dark Throne has taken, from 0 to FADE.max (stepped in hazards.ts). */
export function lightFade(w: World): number {
  if (nightDef(w.night).hazard !== "fade") return 0;
  // A boss felled since the last step (the last boss, as the dawn comes) gives its light back at once.
  return Math.max(0, (w.fade ?? 0) - FADE.perBoss * (w.bosses - (w.fadeN ?? w.bosses)));
}
