import { KEEPERS, type KeeperId } from "./content";
import { progressOf } from "./mastery";
import type { Meta } from "./meta";
import { NIGHTS } from "./nights";
import { nightStars } from "./stages";

/**
 * Renown (leaderboard rework): a keeper's whole story as one number that only
 * grows. Stars won on the stage map, mastery levels, achievements and lamps
 * lit on the calendar all add to it, so the Renown board ranks the players
 * who keep coming back, not the one lucky run. A season tier is left out on
 * purpose: it resets every month, and Renown never goes down.
 */

export const RENOWN_BOARD = "renown";

/** Points per thing done. Stars carry the most: they are the long climb. */
export const PER = { star: 10, level: 4, feat: 15, lamp: 3 } as const;

/** Renown titles, from the first run to about a year of steady play. */
export const RANKS: readonly { at: number; name: string }[] = [
  { at: 0, name: "Wick" },
  { at: 150, name: "Candle" },
  { at: 400, name: "Lamp" },
  { at: 800, name: "Lantern" },
  { at: 1500, name: "Beacon" },
  { at: 2500, name: "Lighthouse" },
  { at: 4000, name: "Morning Star" },
];

export interface Renown {
  score: number;
  stars: number;
  levels: number;
  feats: number;
  lamps: number;
}

export function renownOf(meta: Pick<Meta, "miles" | "mxp" | "feats" | "depth">): Renown {
  const stars = NIGHTS.reduce((s, d) => s + nightStars(meta.miles, d.n), 0);
  // Levels gained: every keeper starts at level 1, so an unplayed keeper adds nothing.
  const levels = KEEPERS.reduce((s, k) => s + progressOf(meta.mxp[k.id] ?? 0).level - 1, 0);
  const feats = meta.feats.length;
  const lamps = meta.depth.cal.lamps;
  return { score: stars * PER.star + levels * PER.level + feats * PER.feat + lamps * PER.lamp, stars, levels, feats, lamps };
}

/** The title a Renown score has earned, and the next one with how far it is. */
export function rankOf(score: number): { name: string; next: { name: string; need: number } | null } {
  let i = 0;
  while (i + 1 < RANKS.length && score >= RANKS[i + 1]!.at) i++;
  const nx = RANKS[i + 1];
  return { name: RANKS[i]!.name, next: nx ? { name: nx.name, need: nx.at - score } : null };
}

/** The line posted with a Renown score: the keeper shown on the board, then the stars and levels behind it. */
export function renownDetail(keeper: KeeperId, r: Renown): string {
  const name = KEEPERS.find((k) => k.id === keeper)?.name ?? "";
  return `${name} · ${r.stars} stars · ${r.levels} levels`;
}

/** What a board row's detail says, read back: the keeper, the time, and how the run ended. */
export interface RunLine {
  keeper: KeeperId | null;
  clock: string | null;
  /** "dawn" for a won Night, "fell" or "left" for a Long Shadow run that stopped, "clear" for one that went all the way. */
  end: "dawn" | "fell" | "left" | "clear" | null;
  /** Whatever else the line said, such as "42 stars · 9 levels" on the Renown board. */
  rest: string;
}

/**
 * Reads a detail the game posted ("Wren · 12:34 · win", "Ivy · fell at 8:02",
 * "Bram" for a finished Long Shadow). Old or odd lines still give back what
 * they can; the rest is kept as plain text.
 */
export function readLine(detail: string | undefined, board: string): RunLine {
  const parts = (detail ?? "").split(" · ").map((p) => p.trim()).filter(Boolean);
  const k = KEEPERS.find((x) => x.name === parts[0]);
  if (k) parts.shift();
  let clock: string | null = null;
  let end: RunLine["end"] = null;
  const rest: string[] = [];
  for (const p of parts) {
    const at = /^(fell|left) at (\d{1,3}:\d\d)$/.exec(p);
    if (at) {
      end = at[1] as "fell" | "left";
      clock = at[2]!;
    } else if (/^\d{1,3}:\d\d$/.test(p) && !clock) clock = p;
    // Older device scores wrote "dawn" where current runs write "win".
    else if (p === "win" || p === "dawn") end = "dawn";
    else rest.push(p);
  }
  if (board === "shadow" && k && !end && !clock && !rest.length) end = "clear";
  return { keeper: k?.id ?? null, clock, end, rest: rest.join(" · ") };
}
