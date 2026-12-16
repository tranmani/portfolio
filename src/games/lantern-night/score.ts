import { embersFor, moonScore } from "./content";
import { shadowGold } from "./shadow";
import { baseScore, type World } from "./sim";
import { PURSE, tv } from "./trinkets";
import { forkGold } from "./workshop";

/**
 * What a run scores and pays, shared by the results screen, the HUD gold
 * counter and the inventory, so all three always show the same numbers.
 * Long Shadow scores the damage dealt to its boss; every other mode scores
 * the night, raised by its moon.
 */
export function runScore(w: World): number {
  return w.mode === "shadow" ? Math.floor(w.dmg ?? 0) : moonScore(baseScore(w), w.moon);
}

/** The gold the ember coins picked up are worth, the Ember Purse included. */
export function coinGold(w: World): number {
  // Whole percents, so 45 coins at +40% pay exactly 63 (45 * 1.4 is 62.999... in floating point).
  const pct = 100 + Math.round(tv(w.shop, "purse", PURSE) * 100);
  return Math.floor(((w.coins ?? 0) * pct) / 100);
}

/** What the run banks, split by source: the score's gold, the coins, and what the Ledger adds to both. */
export interface GoldParts {
  total: number;
  coins: number;
  ledger: number;
}

/** The gold the score alone pays, before coins and the Ledger. */
export function scoreGold(w: World): number {
  const score = runScore(w);
  return w.mode === "shadow" ? shadowGold(score) : embersFor(score);
}

export function goldParts(w: World): GoldParts {
  const coins = coinGold(w);
  const base = scoreGold(w) + coins;
  // Whole percents again, so a +20% Ledger never floors a round payout one short.
  const total = Math.floor((base * Math.round(forkGold(w.shop) * 100)) / 100);
  return { total, coins, ledger: total - base };
}

/**
 * The gold the run banks if it ends now, ember coins picked up included, all
 * raised by the workshop's Ledger row.
 */
export function runGold(w: World): number {
  return goldParts(w).total;
}
