import type { Levels, Stats } from "./content";

/**
 * The workshop's forked rows (phase 7). Each row has four ranks. Ranks 1 and 2
 * buy its base bonus; at rank 3 the player picks one of two paths, and ranks
 * 3 and 4 raise that path. The path can be switched later for free.
 *
 * This file only holds data and pure helpers on a Levels map, so content.ts
 * can read it from stats() without a circular import at load time.
 */

export type ForkId = "keen" | "coat" | "tallow" | "ledger" | "study" | "choice";
export type Path = "a" | "b";

export interface ForkPath {
  name: string;
  /** What one rank of this path adds, for the panels. */
  text: string;
}

export interface Fork {
  id: ForkId;
  name: string;
  /** What one base rank (1 or 2) adds. */
  text: string;
  icon: string;
  a: ForkPath;
  b: ForkPath;
}

/** Ranks in a forked row: two base ranks, then two on the chosen path. */
export const FORK_MAX = 4;
/** The rank from which a path must be chosen. */
export const FORK_AT = 3;

export const FORKS: Fork[] = [
  {
    id: "keen",
    name: "Keen edge",
    text: "+2% Crit chance per rank",
    icon: "u-keen",
    a: { name: "Deep cut", text: "+25% Crit damage per rank" },
    b: { name: "Sure eye", text: "+3% Crit chance per rank" },
  },
  {
    id: "coat",
    name: "Warm coat",
    text: "+0.2 HP per second per rank",
    icon: "u-coat",
    a: { name: "Thick wool", text: "+1 Armor per rank" },
    b: { name: "Hot tea", text: "+0.3 HP per second per rank" },
  },
  {
    id: "tallow",
    name: "Tallow",
    text: "+5% Duration per rank",
    icon: "u-tallow",
    a: { name: "Long wick", text: "+8% Duration per rank" },
    b: { name: "Quick fuse", text: "-3% Cooldown per rank" },
  },
  {
    id: "ledger",
    name: "Ledger",
    text: "+5% Gold per run per rank",
    icon: "u-ledger",
    a: { name: "Coin sense", text: "+10% Gold per run per rank" },
    b: { name: "Lucky find", text: "+6% Luck per rank" },
  },
  {
    id: "study",
    name: "Study",
    text: "+4% XP per rank",
    icon: "u-study",
    a: { name: "Head start", text: "+1 upgrade pick at the start per rank (not in Long Shadow)" },
    b: { name: "Quick study", text: "+6% XP per rank" },
  },
  {
    id: "choice",
    name: "Second thoughts",
    text: "+1 Banish per run per rank",
    icon: "u-choice",
    a: { name: "Clean slate", text: "+1 Reroll per run per rank" },
    b: { name: "Strike out", text: "+1 Banish per run per rank" },
  },
];

export function forkById(id: ForkId): Fork {
  return FORKS.find((f) => f.id === id)!;
}

/** Gold for the next rank of a forked row (rank is the rank owned now). */
export function forkCost(rank: number): number {
  return 60 + rank * 60;
}

/** The key a run's Levels map uses to say a row took path B. */
export const pathKey = (id: ForkId) => `${id}:b`;

function rank(l: Levels, id: ForkId): number {
  const v = l[id];
  return typeof v === "number" && v > 0 ? Math.min(FORK_MAX, Math.floor(v)) : 0;
}

/** Ranks in a row's base bonus (0 to 2). */
export function baseRanks(l: Levels, id: ForkId): number {
  return Math.min(FORK_AT - 1, rank(l, id));
}

/** Ranks on the chosen path (0 to 2), and which path it is. */
export function pathRanks(l: Levels, id: ForkId): { path: Path; n: number } {
  return { path: (l[pathKey(id)] ?? 0) > 0 ? "b" : "a", n: Math.max(0, rank(l, id) - (FORK_AT - 1)) };
}

/** Ranks of one path only: 0 when the row took the other path. */
export function onPath(l: Levels, id: ForkId, p: Path): number {
  const r = pathRanks(l, id);
  return r.path === p ? r.n : 0;
}

/** The forked rows' stat bonuses, added to stats() after the old workshop rows. */
export function forkStats(l: Levels, s: Stats): void {
  s.crit += 0.02 * baseRanks(l, "keen") + 0.03 * onPath(l, "keen", "b");
  s.critDmg += 0.25 * onPath(l, "keen", "a");
  s.regen += 0.2 * baseRanks(l, "coat") + 0.3 * onPath(l, "coat", "b");
  s.armor += onPath(l, "coat", "a");
  s.dur += 0.05 * baseRanks(l, "tallow") + 0.08 * onPath(l, "tallow", "a");
  s.haste *= Math.pow(0.97, onPath(l, "tallow", "b"));
  s.luck += 0.06 * onPath(l, "ledger", "b");
}

/** The run's gold multiplier from the Ledger row. */
export function forkGold(l: Levels): number {
  return 1 + 0.05 * baseRanks(l, "ledger") + 0.1 * onPath(l, "ledger", "a");
}

/** The run's XP multiplier from the Study row. */
export function forkXp(l: Levels): number {
  return 1 + 0.04 * baseRanks(l, "study") + 0.06 * onPath(l, "study", "b");
}

/** Upgrade picks a Survival or Endless run opens with (Head start). */
export function forkPicks(l: Levels): number {
  return onPath(l, "study", "a");
}

export function forkRerolls(l: Levels): number {
  return onPath(l, "choice", "a");
}

export function forkBanish(l: Levels): number {
  return baseRanks(l, "choice") + onPath(l, "choice", "b");
}
