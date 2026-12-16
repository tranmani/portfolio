/**
 * The days and weeks from which a game's Daily or Weekly plays by new rules
 * (src/games/lantern-night/rules.ts). The device keeps those boards apart by rules
 * generation, so a tab left open on an older page cannot put an old-rules score
 * on the new board. The score Worker keeps the same table (workers/scores/index.js,
 * RULES), and the tests hold both to the game's own rules.
 */
export const BOARD_GEN: Record<string, { daily: [string, number][]; weekly: [string, number][] }> = {
  "lantern-night": {
    daily: [["2026-12-26", 8], ["2026-12-28", 9]],
    weekly: [["2026-W53", 8], ["2027-W01", 9]],
  },
};

/**
 * From this generation a switched board is stored under a key prefix of its own
 * (`board:<game>:daily~g9:<day>`). A page from before it prunes every key under
 * `board:<game>:daily:` that it does not know, so a board kept there would be erased
 * by a tab left open across the switch. Generation 8 boards keep their older key.
 */
export const OWN_PREFIX_GEN = 9;

/** The key prefixes this page keeps a game's Daily or Weekly boards under: the old one, and one per later generation it knows. */
export function boardPrefixes(game: string, kind: "daily" | "weekly"): string[] {
  const gens = (BOARD_GEN[game]?.[kind] ?? []).map(([, g]) => g).filter((g) => g >= OWN_PREFIX_GEN);
  return [`board:${game}:${kind}:`, ...gens.map((g) => `board:${game}:${kind}~g${g}:`)];
}

/** The rules generation a Daily (by date) or Weekly (by ISO week) board belongs to, or 0 for one from before any switch. */
export function boardGen(game: string, kind: "daily" | "weekly", key: string): number {
  let gen = 0;
  for (const [from, g] of BOARD_GEN[game]?.[kind] ?? []) if (key >= from) gen = g;
  return gen;
}
