import { Rand, dailySeed, dailyStillOpen, weekStillOpen } from "../core/rng";
import { KEEPERS, type KeeperId } from "./content";
import { NIGHTS } from "./nights";

/**
 * Which rules a new run plays by. The Daily follows its date, so one day's board
 * never mixes two rule sets; every other mode plays by the newest rules.
 */

const GAME = "lantern-night";

/** The first day the Daily plays with omens. Earlier dailies keep the old rules, so one board never mixes the two. */
export const NEW_RULES_DAY = "2026-12-14";
/** The first day the Daily plays with boss attacks, the arena and Flash Powder (rules generation 3). */
const GEN3_DAY = "2026-12-16";
/** The first day the Daily plays with bigger chests and banishing (rules generation 4). */
const GEN4_DAY = "2026-12-18";
/** The first day the Daily plays with Lantern skills (rules generation 5). */
const GEN5_DAY = "2026-12-20";
/** The first day the Daily plays on any of the Nights, with formations (rules generation 6). */
const GEN6_DAY = "2026-12-22";
/** The first day the Daily plays with the second arsenal, props and ember coins (rules generation 7). */
const GEN7_DAY = "2026-12-24";

/** The rules a new run plays by: the Daily by its date, so one day's board never mixes two rule sets. */
export function rulesFor(id: string, date: string): number {
  if (id !== "daily") return 7;
  return date < NEW_RULES_DAY ? 1 : date < GEN3_DAY ? 2 : date < GEN4_DAY ? 3 : date < GEN5_DAY ? 4 : date < GEN6_DAY ? 5 : date < GEN7_DAY ? 6 : 7;
}

/** The Daily's keeper and, from generation 6, its Night: the same for everyone on a day. */
export function dailyDraw(gen: number): { keeper: KeeperId; night: number } {
  const r = new Rand(dailySeed(GAME) ^ 0x2545f491);
  const keeper = KEEPERS[r.int(0, KEEPERS.length - 1)]!.id;
  return { keeper, night: gen >= 6 ? r.int(1, NIGHTS.length) : 1 };
}

/** False for a saved race run that can no longer be finished for its board, or that plays by rules its board has left. */
export function stillPlayable(w: { mode: string; gen?: number }, date: string, now = new Date()): boolean {
  if (w.mode === "daily" && !dailyStillOpen(date, now)) return false;
  // A Weekly run closes with its week (plus the Monday after, for a run dealt late on Sunday).
  if (w.mode === "weekly" && !weekStillOpen(date, now)) return false;
  // A Daily begun on an old page after the switch would put old-rules scores on the new board.
  return w.mode !== "daily" || (w.gen ?? 1) >= rulesFor("daily", date);
}
