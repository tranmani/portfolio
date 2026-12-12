/** A greedy player for Merge Isle's balance tests: merges at once, buys the cheapest useful thing. */
import { SHOP } from "../src/games/merge-isle/content";
import { build, buildCost, buyShop, canBuild, findPair, fx, goalMet, merge, shopCost, shopMax, tap, tick } from "../src/games/merge-isle/rules";
import type { Game } from "../src/games/merge-isle/state";

export interface BotOpts {
  /** Taps a second on the best building. */
  taps?: number;
  /** Stop after this many seconds. */
  limit?: number;
}

/** Plays the current island until its goal, one second at a time. Returns the seconds it took. */
export function playIsle(g: Game, o: BotOpts = {}): number {
  const limit = o.limit ?? 4 * 3600;
  const taps = o.taps ?? 0.5;
  let t = 0;
  let owed = 0;
  while (!goalMet(g) && t < limit) {
    t++;
    tick(g, 1);
    owed += taps;
    for (; owed >= 1; owed--) {
      let top = -1;
      g.isle.plots.forEach((lv, p) => {
        if (lv && (top < 0 || lv > g.isle.plots[top]!)) top = p;
      });
      if (top >= 0) tap(g, top);
    }
    for (let pair = findPair(g.isle); pair; pair = findPair(g.isle)) merge(g, pair[0], pair[1]);
    for (let n = 0; n < 200; n++) {
      const opts = SHOP.filter((s) => g.isle.shop[s.id] < shopMax(g, s.id)).map((s) => [shopCost(g, s.id), s.id] as const);
      opts.sort((a, b) => a[0] - b[0]);
      const cheap = opts[0];
      if (cheap && cheap[0] <= g.isle.coins && cheap[0] < buildCost(g.isle) * 12) {
        buyShop(g, cheap[1]);
        continue;
      }
      if (canBuild(g)) {
        build(g);
        for (let pair = findPair(g.isle); pair; pair = findPair(g.isle)) merge(g, pair[0], pair[1]);
        continue;
      }
      break;
    }
    fx.length = 0;
  }
  return t;
}
