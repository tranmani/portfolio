/**
 * The island behind the title screen: a sample island that slowly builds and merges by itself.
 * It never touches a player's game, and only moves plots, so no goal, task or feat can fire.
 */
import { emptyPlot, findPair, fx, isOpen, newGame } from "./rules";
import type { Game } from "./state";
import type { View } from "./view3d";

const START = [3, 1, 2, 4, 1, 5, 2, 0, 6, 3, 1, 2];

/** A fresh sample island with a few buildings already on it. */
export function sampleIsle(): Game {
  wait = 1.6;
  const g = newGame("run", 7);
  g.isle.plots = g.isle.plots.map((n, p) => (isOpen(g.isle, p) ? START[p % START.length]! : n));
  fx.length = 0;
  return g;
}

let wait = 1.6;

export function playIsle(g: Game, dt: number, view: View): void {
  if (!showcase(g, dt)) return;
  view.sync(g);
  for (const effect of fx) view.fx(effect);
  fx.length = 0;
}

/** One calm beat of the demo: a merge, else a new Tent, else a fresh island. True when plots changed. */
export function showcase(g: Game, dt: number): boolean {
  wait -= dt;
  if (wait > 0) return false;
  wait = 2.4;
  const i = g.isle;
  const pair = findPair(i);
  if (pair && i.plots[pair[1]]! < 7) {
    const [a, b] = pair;
    const lv = i.plots[b]! + 1;
    i.plots[a] = 0;
    i.plots[b] = lv;
    fx.push({ k: "merge", at: b, from: a, lv });
    return true;
  }
  const p = emptyPlot(i);
  if (p >= 0) {
    i.plots[p] = 1 + Math.floor(Math.random() * 2);
    fx.push({ k: "spawn", at: p, lv: i.plots[p]!, how: "build" });
    return true;
  }
  i.plots = sampleIsle().isle.plots;
  return true;
}
