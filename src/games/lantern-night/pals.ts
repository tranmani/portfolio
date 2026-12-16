import type { Levels } from "./content";

/**
 * Companions (phase 8): one small moth that flies with the keeper. There are
 * four, each with a single behaviour, and each is won through an achievement.
 * A player takes one into a run, chosen on the way in, like the trinkets. The
 * Daily and the Weekly leave it at home.
 *
 * A run carries its companion in its Levels map as "p:<id>" = 1 (loadout.ts),
 * so a saved run keeps the companion it began with. This file holds what each
 * one is; companions.ts flies it.
 */

export type PalId = "gleaner" | "hush" | "crest" | "cinder";

export interface Pal {
  id: PalId;
  name: string;
  /** What it does, in one sentence. */
  text: string;
  /** The achievement that wins it. */
  feat: string;
  /** Its light, for the glow under it and its pulse. */
  color: string;
  /** Why it does nothing in Long Shadow, when it does nothing there. */
  shadowIdle?: string;
}

/** Gleaner: how far from the keeper it looks for gems, and how wide one sweep gathers. */
export const GLEAN_REACH = 320;
export const GLEAN_SWEEP = 40;
/** Hush: the pulse's radius, its period and how long it slows. */
export const HUSH_R = 140;
export const HUSH_EVERY = 6;
export const HUSH_HOLD = 2;
/** Crest: one hit taken for the keeper, then this long to ready again. */
export const CREST_EVERY = 15;
/** Cinder: bite reach from the keeper, the wait between bites and the base bite. */
export const CINDER_REACH = 200;
export const CINDER_EVERY = 1;
export const CINDER_DMG = 11;

export const PALS: Pal[] = [
  {
    id: "gleaner",
    name: "Gilded Gleaner",
    text: `Flies out for XP gems up to ${GLEAN_REACH} away and sends each cluster it reaches to you.`,
    feat: "moth",
    color: "#ffd36b",
    shadowIdle: "it has no XP gems",
  },
  {
    id: "hush",
    name: "Hush Moth",
    text: `Every ${HUSH_EVERY} seconds, a quiet pulse slows the shadows near you for ${HUSH_HOLD} seconds.`,
    feat: "untouched",
    color: "#a9c8ff",
  },
  {
    id: "crest",
    name: "Crest Moth",
    text: `Takes one hit for you, then needs ${CREST_EVERY} seconds to ready its shield again.`,
    feat: "nowind",
    color: "#fff1c4",
  },
  {
    id: "cinder",
    name: "Cinder Moth",
    text: `Darts at the nearest shadow within ${CINDER_REACH} and bites it once a second. Bites grow with your Might and level.`,
    feat: "k1000",
    color: "#ff7a45",
  },
];

export const palById = (id: string): Pal | undefined => PALS.find((p) => p.id === id);
export const isPal = (v: unknown): v is PalId => typeof v === "string" && PALS.some((p) => p.id === v);
export const palKey = (id: PalId) => `p:${id}`;

/** The companion a run carries, or null. */
export function palOf(l: Levels): PalId | null {
  for (const p of PALS) if ((l[palKey(p.id)] ?? 0) > 0) return p.id;
  return null;
}

/** A Cinder bite: it grows with Might and, gently, with the keeper's level. */
export const cinderBite = (might: number, level: number) => CINDER_DMG * might * (1 + level * 0.03);
