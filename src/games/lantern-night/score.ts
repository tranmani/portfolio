import { embersFor, moonScore } from "./content";
import { shadowGold } from "./shadow";
import { baseScore, type World } from "./sim";

/**
 * What a run scores and pays, shared by the results screen, the HUD gold
 * counter and the inventory, so all three always show the same numbers.
 * Long Shadow scores the damage dealt to its boss; every other mode scores
 * the night, raised by its moon.
 */
export function runScore(w: World): number {
  return w.mode === "shadow" ? Math.floor(w.dmg ?? 0) : moonScore(baseScore(w), w.moon);
}

/** The gold the run banks if it ends now, ember coins picked up included. */
export function runGold(w: World): number {
  const score = runScore(w);
  return (w.mode === "shadow" ? shadowGold(score) : embersFor(score)) + (w.coins ?? 0);
}
