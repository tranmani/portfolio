import { describe, expect, it } from "vitest";
import { BUILDINGS, ISLANDS, MAX_PLOTS, OPEN_ORDER, PERKS, SHOP, START_PLOTS, buildingName, islandDef, shortCoins, shortRate } from "../src/games/merge-isle/content";
import {
  build, buildCost, buyPerk, buyShop, canMerge, catchGull, emptyPlot, fx, goalMet, income, isOpen, lavaPlots, merge, move, newGame, openCount, sail, sailPearls, settleAway, tick, validGame,
} from "../src/games/merge-isle/rules";
import { playIsle } from "./merge-isle-bot";

describe("merge isle content", () => {
  it("opens land from the middle and covers every plot once", () => {
    expect(new Set(OPEN_ORDER).size).toBe(MAX_PLOTS);
    expect(BUILDINGS[9]).toBe("Lighthouse");
    expect(buildingName(13)).toBe("Wonder 1");
    expect(shortCoins(1234)).toBe("1.23K");
    // Small rates keep a decimal, so two 2.5/s roofs read as the 5/s total.
    expect(shortRate(2.5)).toBe("2.5");
    expect(shortRate(12)).toBe("12");
    expect(shortRate(1234)).toBe("1.23K");
    expect(shortCoins(5_600_000)).toBe("5.6M");
    expect(islandDef(ISLANDS.length).goal).toBeGreaterThan(islandDef(ISLANDS.length - 1).goal);
  });
  it("prices rise and texts read", () => {
    for (const s of SHOP) expect(s.cost(1)).toBeGreaterThan(s.cost(0));
    for (const p of PERKS) expect(p.text(1).length).toBeGreaterThan(5);
  });
});

describe("merge isle rules", () => {
  it("starts with a pair to merge", () => {
    const g = newGame("run", 1);
    expect(openCount(g.isle)).toBe(START_PLOTS);
    const [a, b] = [OPEN_ORDER[0]!, OPEN_ORDER[1]!];
    expect(canMerge(g, a, b)).toBe(true);
    expect(merge(g, a, b)).toBe(true);
    expect(g.isle.plots[b]).toBe(2);
    expect(g.isle.plots[a]).toBe(0);
    expect(g.found).toBe(2);
    expect(fx.some((f) => f.k === "new" && f.lv === 2)).toBe(true);
    fx.length = 0;
  });
  it("moves, swaps and refuses closed plots", () => {
    const g = newGame("run", 1);
    const [a, b, c] = [OPEN_ORDER[0]!, OPEN_ORDER[1]!, OPEN_ORDER[2]!];
    g.isle.plots[b] = 3;
    expect(move(g, a, c)).toBe(true);
    expect(g.isle.plots[c]).toBe(1);
    expect(move(g, c, b)).toBe(true);
    expect(g.isle.plots[b]).toBe(1);
    expect(g.isle.plots[c]).toBe(3);
    const closed = OPEN_ORDER[MAX_PLOTS - 1]!;
    expect(isOpen(g.isle, closed)).toBe(false);
    expect(move(g, b, closed)).toBe(false);
    fx.length = 0;
  });
  it("builds and earns", () => {
    const g = newGame("run", 1);
    g.isle.coins = 100;
    const cost = buildCost(g.isle);
    const p = build(g);
    expect(p).toBeGreaterThanOrEqual(0);
    expect(g.isle.coins).toBe(100 - cost);
    expect(buildCost(g.isle)).toBeGreaterThan(cost);
    const before = g.isle.coins;
    tick(g, 1);
    expect(g.isle.coins - before).toBeCloseTo(income(g), 5);
    fx.length = 0;
  });
  it("queues crates on a full island and places them when room opens", () => {
    const g = newGame("run", 1);
    for (let k = 0; k < openCount(g.isle); k++) g.isle.plots[OPEN_ORDER[k]!] = k + 1;
    expect(emptyPlot(g.isle)).toBe(-1);
    tick(g, 30);
    const waiting = g.isle.queue.length;
    expect(waiting).toBeGreaterThan(1);
    g.isle.coins = 1e9;
    expect(buyShop(g, "land")).toBe(true);
    // Two new plots take two waiting crates.
    expect(g.isle.queue.length).toBe(waiting - 2);
    fx.length = 0;
  });
  it("doubles income with the gull", () => {
    const g = newGame("run", 1);
    fx.length = 0;
    tick(g, 45);
    expect(g.isle.gull).toBeGreaterThan(0);
    // The arrival is an effect of its own, for the chirp and the screen-reader line.
    expect(fx.some((f) => f.k === "gullIn")).toBe(true);
    expect(catchGull(g)).toBe(true);
    expect(income(g)).toBeCloseTo(income(g, false) * 2, 5);
    fx.length = 0;
  });
  it("accepts a real save and refuses a broken one", () => {
    const g = newGame("run", 1);
    expect(validGame(JSON.parse(JSON.stringify(g)))).toBe(true);
    expect(validGame({ ...g, isle: { ...g.isle, plots: g.isle.plots.slice(1) } })).toBe(false);
    expect(validGame({ ...g, isle: { ...g.isle, coins: Number.NaN } })).toBe(false);
    expect(validGame(null)).toBe(false);
  });
  it("pays half while away, capped", () => {
    const g = newGame("run", 1, 0);
    const per = income(g, false);
    const r = settleAway(g, 3600 * 1000);
    expect(r.seconds).toBe(3600);
    expect(r.coins).toBeCloseTo(per * 3600 * 0.5, 3);
    const r2 = settleAway(g, 3600 * 1000 + 99 * 3600 * 1000);
    expect(r2.seconds).toBe(2 * 3600);
    // A half-minute away still pays.
    const r3 = settleAway(g, 3600 * 1000 + 99 * 3600 * 1000 + 30 * 1000);
    expect(r3.seconds).toBe(30);
    expect(r3.coins).toBeGreaterThan(0);
  });
  it("gives an island with fewer plots lava", () => {
    const g = newGame("run", 1);
    g.isle.idx = 4;
    expect(lavaPlots(g.isle)).toHaveLength(4);
    expect(openCount(g.isle)).toBe(START_PLOTS - 4);
  });
  it("survives a save as JSON", () => {
    const g = newGame("run", 5);
    tick(g, 20);
    const back = JSON.parse(JSON.stringify(g));
    tick(g, 50);
    tick(back, 50);
    expect(back).toEqual(g);
    fx.length = 0;
  });
});

describe("merge isle balance", () => {
  it("reaches the first Lighthouse in about ten to sixteen minutes", () => {
    const g = newGame("run", 11);
    const t = playIsle(g, { taps: 0.5 });
    expect(goalMet(g)).toBe(true);
    expect(t / 60).toBeGreaterThan(8);
    expect(t / 60).toBeLessThan(16);
    expect(sailPearls(g)).toBeGreaterThan(5);
  });
  it("keeps the charted islands at ten to thirty minutes and the first far isle reachable", () => {
    const g = newGame("run", 12);
    const times: number[] = [];
    for (let k = 0; k < 7; k++) {
      times.push(playIsle(g, { taps: 0.5, limit: 3 * 3600 }));
      expect(goalMet(g)).toBe(true);
      const n = sail(g);
      expect(n).toBeGreaterThan(0);
      // Spend Pearls cheapest first.
      for (;;) {
        const ids = PERKS.map((p) => p.id).filter((id) => g.perks[id] < PERKS.find((p) => p.id === id)!.max);
        ids.sort((a, b) => PERKS.find((p) => p.id === a)!.cost(g.perks[a]) - PERKS.find((p) => p.id === b)!.cost(g.perks[b]));
        if (!ids.length || !buyPerk(g, ids[0]!)) break;
      }
    }
    expect(g.sails).toBe(7);
    for (const t of times.slice(0, ISLANDS.length)) expect(t / 60).toBeLessThan(30);
    for (const t of times.slice(1, ISLANDS.length)) expect(t / 60).toBeGreaterThan(4);
    fx.length = 0;
  });
});
