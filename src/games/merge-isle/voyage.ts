/**
 * Voyages and curios: the boat sails to an island already reached, for half an
 * hour, four hours or twelve, on the wall clock, so it keeps sailing while the
 * game is closed. It comes home with curios from that island's set of five.
 * A second copy of a curio raises its level, up to five; every level adds 1%
 * to all income, and a full set of five adds the set's own bonus.
 *
 * Pure rules: no DOM, no three.js. Island Rush has no boat and no curios.
 */
import { Rand } from "../core/rng";
import { pearlScale } from "./daily";
import type { Game, Voyage } from "./state";

/** The six curio sets, one per island kind, in island order. */
export const SETS = [
  { id: "meadow", name: "Meadow", bonus: "+10% income" },
  { id: "palm", name: "Palm", bonus: "crates come 5% sooner" },
  { id: "frost", name: "Frost", bonus: "earn 60% while away, up from 50%" },
  { id: "shroom", name: "Shroom", bonus: "+1 Pearl each time you sail on" },
  { id: "ember", name: "Ember", bonus: "orders pay 25% more" },
  { id: "cloud", name: "Cloud", bonus: "double income from the golden gull lasts 10 s longer" },
] as const;

export type SetId = (typeof SETS)[number]["id"];

export const PER_SET = 5;
export const CURIO_COUNT = SETS.length * PER_SET;
export const CURIO_MAX = 5;
/** Income each curio level adds. */
export const CURIO_BONUS = 0.01;

/** Curio names by set, commonest first. */
const NAMES: Record<SetId, readonly string[]> = {
  meadow: ["Clover Charm", "Cow Bell", "Spring Egg", "Straw Doll", "Honey Jar"],
  palm: ["Conch Horn", "Coconut Cup", "Starfish", "Pearl Oyster", "Bottle Message"],
  frost: ["Snow Globe", "Ice Crystal", "Wool Mitten", "Silver Skate", "Aurora Lantern"],
  shroom: ["Glow Cap", "Acorn Cup", "Moss Toad", "Spore Lamp", "Root Key"],
  ember: ["Obsidian Shard", "Fire Opal", "Ember Lantern", "Basalt Owl", "Salamander Charm"],
  cloud: ["Sky Quill", "Sky Compass", "Cloud Jar", "Little Kite", "Sunstone"],
};

/** How often each curio of a set comes home, commonest first: the last one is rare. */
export const WEIGHTS = [40, 28, 18, 10, 4] as const;
export const RARITY = ["Common", "Common", "Uncommon", "Rare", "Very rare"] as const;

export interface CurioDef {
  /** 0 to 29: set * 5 + rank. */
  n: number;
  set: number;
  rank: number;
  name: string;
  /** Picture under /games/merge-isle/curios/. */
  pic: string;
}

export const CURIOS: readonly CurioDef[] = SETS.flatMap((s, set) =>
  NAMES[s.id].map((name, rank) => ({ n: set * PER_SET + rank, set, rank, name, pic: `/games/merge-isle/curios/${s.id}-${rank + 1}.webp` })),
);

/** The three voyage lengths: minutes away, curios brought home and Pearl shares. */
export const LENGTHS = [
  { label: "30 minutes", min: 30, curios: 1, pearls: 0 },
  { label: "4 hours", min: 240, curios: 3, pearls: 1 },
  { label: "12 hours", min: 720, curios: 6, pearls: 3 },
] as const;

/** The longest voyage always brings one curio the set is still missing, while it misses any. */
export const SURE_NEW = 2;

/** Copies held of each curio, capped at CURIO_MAX; the copy count is the level. */
export function curios(g: Game): number[] {
  if (!g.curios || g.curios.length !== CURIO_COUNT) g.curios = Array.from({ length: CURIO_COUNT }, (_, k) => g.curios?.[k] ?? 0);
  return g.curios;
}

export const curioLevel = (g: Pick<Game, "curios">, n: number): number => g.curios?.[n] ?? 0;

export function setOwned(g: Pick<Game, "curios">, set: number): number {
  let k = 0;
  for (let r = 0; r < PER_SET; r++) if (curioLevel(g, set * PER_SET + r) > 0) k++;
  return k;
}

export const setDone = (g: Pick<Game, "curios" | "mode">, set: number): boolean => g.mode === "run" && setOwned(g, set) === PER_SET;

export function curioLevels(g: Pick<Game, "curios">): number {
  return (g.curios ?? []).reduce((a, b) => a + b, 0);
}

/** Everything the curios add to income: 1% a level, and the Meadow set's 10%. */
export function curioMult(g: Pick<Game, "curios" | "mode">): number {
  if (g.mode !== "run") return 1;
  return (1 + CURIO_BONUS * curioLevels(g)) * (setDone(g, 0) ? 1.1 : 1);
}

/** The island kinds reached so far: a set's island must have been visited before the boat knows the way. */
export const setOpen = (g: Pick<Game, "isle">, set: number): boolean => g.isle.idx >= set;

export function canSail(g: Game, set: number): boolean {
  return g.mode === "run" && !g.voyage && set >= 0 && set < SETS.length && setOpen(g, set);
}

export function startVoyage(g: Game, set: number, len: number, now = Date.now()): boolean {
  const l = LENGTHS[len];
  if (!l || !canSail(g, set)) return false;
  g.voyage = { set, len, start: now, end: now + l.min * 60_000 };
  return true;
}

/** Milliseconds until the boat is home: 0 when it is back. A clock moved back keeps it at sea. */
export function voyageLeft(v: Voyage, now = Date.now()): number {
  return Math.max(0, v.end - Math.max(now, v.start));
}

export const boatHome = (g: Pick<Game, "voyage" | "mode">, now = Date.now()): boolean => g.mode === "run" && !!g.voyage && voyageLeft(g.voyage, now) === 0 && now >= g.voyage.start;

/** Share of the voyage sailed, 0 to 1. */
export function voyageDone(v: Voyage, now = Date.now()): number {
  return Math.min(1, Math.max(0, (now - v.start) / (v.end - v.start)));
}

export interface Haul {
  set: number;
  /** One entry per curio brought home: its number, its level after it, whether it was new, and whether it came past the cap. */
  got: { n: number; lv: number; fresh: boolean; spare: boolean }[];
  /** Pearls paid: the voyage's own share plus one share for every copy past level five. */
  pearls: number;
  /** The Pearls one spare copy paid, fixed at unloading so the haul cards match the total. */
  share: number;
}

function draw(r: Rand, missing: number[] | null): number {
  const pool = missing ?? [0, 1, 2, 3, 4];
  let total = 0;
  for (const k of pool) total += WEIGHTS[k]!;
  let x = r.next() * total;
  for (const k of pool) {
    x -= WEIGHTS[k]!;
    if (x < 0) return k;
  }
  return pool[pool.length - 1]!;
}

/** Empties the boat once it is home: curios, Pearls and Fame. Returns null while it is still out. */
export function unload(g: Game, now = Date.now()): Haul | null {
  const v = g.voyage;
  if (!v || !boatHome(g, now)) return null;
  const l = LENGTHS[v.len] ?? LENGTHS[0];
  const have = curios(g);
  const r = new Rand(g.rng);
  const scale = pearlScale(g);
  const haul: Haul = { set: v.set, got: [], pearls: l.pearls * scale, share: scale };
  for (let k = 0; k < l.curios; k++) {
    const missing = [0, 1, 2, 3, 4].filter((rank) => have[v.set * PER_SET + rank] === 0);
    const sure = v.len === SURE_NEW && k === 0 && missing.length > 0;
    const n = v.set * PER_SET + draw(r, sure ? missing : null);
    const spare = have[n]! >= CURIO_MAX;
    const fresh = have[n] === 0;
    if (spare) haul.pearls += scale;
    else have[n]!++;
    haul.got.push({ n, lv: have[n]!, fresh, spare });
  }
  g.rng = r.s;
  g.pearls += haul.pearls;
  g.fame += haul.pearls;
  g.voyages = (g.voyages ?? 0) + 1;
  delete g.voyage;
  return haul;
}

export function validVoyage(g: Pick<Game, "voyage" | "curios" | "voyages">): boolean {
  const v = g.voyage;
  const c = g.curios;
  return (
    (v === undefined ||
      (typeof v === "object" &&
        v !== null &&
        Number.isInteger(v.set) && v.set >= 0 && v.set < SETS.length && Number.isInteger(v.len) && !!LENGTHS[v.len] && Number.isFinite(v.start) && Number.isFinite(v.end) && v.end > v.start)) &&
    (c === undefined || (Array.isArray(c) && c.length <= CURIO_COUNT && c.every((n) => Number.isInteger(n) && n >= 0 && n <= CURIO_MAX))) &&
    (g.voyages === undefined || (Number.isInteger(g.voyages) && g.voyages >= 0))
  );
}
