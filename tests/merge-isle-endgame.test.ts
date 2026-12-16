import { describe, expect, it } from "vitest";
import { Rand } from "../src/games/core/rng";
import { OPEN_ORDER, aBuilding, islandDef } from "../src/games/merge-isle/content";
import {
  FEST_TIERS, ORDER_SLOTS, ORDER_WAIT, ORDERS_FROM, SHIP_FIRST, SHIP_GAP, STAR_AT, featured, festLeft, festName, festNow, longMult, mergePoints, orderLevel, starsFor, totalStars, weekKey,
} from "../src/games/merge-isle/endgame";
import { canDeliver, deliver, deliverPlot, festAdd, fx, goalMet, income, merge, newGame, orderCoins, sail, tick, validGame } from "../src/games/merge-isle/rules";

const MON = Date.parse("2026-12-14T09:00:00Z");

function withBest(best: number) {
  const g = newGame("run", 7, MON);
  g.isle.best = best;
  fx.length = 0;
  return g;
}

describe("merge isle orders", () => {
  it("names buildings with the right article", () => {
    expect(aBuilding(7)).toBe("an Inn");
    expect(aBuilding(5)).toBe("a Windmill");
  });
  it("ships dock once a Cottage is built, one at a time, up to the slot limit", () => {
    const g = withBest(ORDERS_FROM - 1);
    tick(g, SHIP_FIRST + 1);
    expect(g.isle.orders).toEqual([]);
    g.isle.best = ORDERS_FROM + 2;
    tick(g, SHIP_FIRST + 1);
    expect(g.isle.orders!.length).toBe(1);
    for (let k = 0; k < 5; k++) tick(g, SHIP_GAP);
    expect(g.isle.orders!.length).toBe(ORDER_SLOTS);
    for (const o of g.isle.orders!) {
      expect(o.lv).toBeGreaterThanOrEqual(g.isle.best - 3);
      expect(o.lv).toBeLessThanOrEqual(g.isle.best - 1);
    }
    expect(fx.filter((f) => f.k === "ship").length).toBe(ORDER_SLOTS);
    fx.length = 0;
  });
  it("an unfilled ship sails off and frees its dock", () => {
    const g = withBest(8);
    g.isle.orders = [{ lv: 6, pearls: 0, t: 5 }, { lv: 7, pearls: 0 }];
    g.isle.shipT = 1e6;
    tick(g, 6);
    expect(g.isle.orders.map((o) => o.lv)).toEqual([7]);
    expect(fx.some((f) => f.k === "sailed" && f.lv === 6)).toBe(true);
    tick(g, ORDER_WAIT);
    expect(g.isle.orders).toEqual([]);
    fx.length = 0;
  });
  it("never asks for a level that Build and crates can no longer make", () => {
    const g = withBest(4);
    const idx = Array.from({ length: 12 }, (_, k) => k).find((k) => (islandDef(k).crateUp ?? 0) > 0)!;
    g.isle.idx = idx;
    g.isle.shop.builder = 4;
    // Build gives a Windmill and crates a Hut here, so nothing makes a Tent any more.
    const floor = 1 + islandDef(idx).crateUp!;
    const r = new Rand(3);
    for (let k = 0; k < 200; k++) {
      const lv = orderLevel(g.isle, r);
      expect(lv).toBeGreaterThanOrEqual(floor);
      expect(lv).toBeLessThanOrEqual(3);
    }
  });
  it("delivers the matching building farthest from the middle and pays for it", () => {
    const g = withBest(9);
    g.isle.plots.fill(0);
    const near = OPEN_ORDER[0]!;
    const far = OPEN_ORDER[3]!;
    g.isle.plots[near] = 7;
    g.isle.plots[far] = 7;
    g.isle.orders = [{ lv: 7, pearls: 2 }, { lv: 8, pearls: 0 }];
    expect(canDeliver(g, 1)).toBe(false);
    expect(deliver(g, 1)).toBe(false);
    expect(deliverPlot(g.isle, 7)).toBe(far);
    const pay = orderCoins(g, 7);
    const pearls = g.pearls;
    expect(deliver(g, 0)).toBe(true);
    expect(g.isle.plots[far]).toBe(0);
    expect(g.isle.plots[near]).toBe(7);
    expect(g.isle.coins).toBeCloseTo(pay);
    expect(g.pearls).toBe(pearls + 2);
    expect(g.isle.delivered).toBe(1);
    expect(g.isle.orders).toEqual([{ lv: 8, pearls: 0 }]);
    expect(fx.some((f) => f.k === "order" && f.at === far)).toBe(true);
    fx.length = 0;
  });
  it("Island Rush has no orders, stars or festival", () => {
    const g = newGame("daily", 7, MON);
    g.isle.best = 9;
    tick(g, 120);
    expect(g.isle.orders ?? []).toEqual([]);
    g.isle.plots[OPEN_ORDER[0]!] = 3;
    g.isle.plots[OPEN_ORDER[1]!] = 3;
    merge(g, OPEN_ORDER[0]!, OPEN_ORDER[1]!);
    expect(g.mastery).toBeUndefined();
    expect(g.fest).toBeUndefined();
    expect(longMult({ mode: "daily", mastery: [0, 0, 500], relics: 5 })).toBe(1);
    fx.length = 0;
  });
});

describe("merge isle mastery", () => {
  it("counts merges per level into stars that raise income", () => {
    expect(STAR_AT.map(starsFor)).toEqual([1, 2, 3]);
    expect(starsFor(STAR_AT[0] - 1)).toBe(0);
    const g = withBest(5);
    const a = OPEN_ORDER[0]!;
    const b = OPEN_ORDER[1]!;
    const before = income(g, false);
    for (let k = 0; k < STAR_AT[0]; k++) {
      g.isle.plots[a] = 2;
      g.isle.plots[b] = 2;
      expect(merge(g, a, b)).toBe(true);
    }
    expect(g.mastery![3]).toBe(STAR_AT[0]);
    expect(totalStars(g)).toBe(1);
    expect(fx.some((f) => f.k === "star" && f.lv === 3 && f.stars === 1)).toBe(true);
    g.isle.plots[a] = 0;
    // Same plots, one more star: income is up 2% (the merged Cabins sit on b either way).
    g.mastery![3] = 0;
    const plain = income(g, false);
    g.mastery![3] = STAR_AT[0];
    expect(income(g, false) / plain).toBeCloseTo(1.02);
    expect(before).toBeGreaterThan(0);
    fx.length = 0;
  });
});

describe("merge isle festival", () => {
  it("weeks start on Monday and rotate their name and featured building", () => {
    expect(weekKey(MON)).toBe("2026-12-14");
    expect(weekKey(Date.parse("2026-12-20T23:59:00Z"))).toBe("2026-12-14");
    expect(weekKey(Date.parse("2026-12-21T00:00:00Z"))).toBe("2026-12-21");
    expect(festName("2026-12-14")).not.toBe(festName("2026-12-21"));
    for (const w of ["2026-12-14", "2026-12-21", "2027-01-04"]) {
      expect(featured(w)).toBeGreaterThanOrEqual(4);
      expect(featured(w)).toBeLessThanOrEqual(10);
    }
    expect(festLeft("2026-12-14", MON)).toBe(Date.parse("2026-12-21T00:00:00Z") - MON);
    const f = featured("2026-12-14");
    expect(mergePoints("2026-12-14", f, false)).toBe(5);
    expect(mergePoints("2026-12-14", f === 4 ? 5 : 4, false)).toBe(1);
    expect(mergePoints("2026-12-14", f, true)).toBe(0);
  });
  it("pays every tier once, ending with a relic, and restarts the next week", () => {
    const g = withBest(6);
    g.isle.plots.fill(0);
    // No daily tasks today, so only the festival track pays Pearls here.
    g.daily = { day: "", shells: 0, tday: "2026-12-14", tasks: [], swept: false };
    const pearls = g.pearls;
    festAdd(g, FEST_TIERS[FEST_TIERS.length - 1]!.at);
    expect(g.fest!.got).toBe(FEST_TIERS.length);
    const want = FEST_TIERS.reduce((n, t) => n + (t.pearls ?? 0), 0);
    expect(g.pearls).toBe(pearls + want);
    expect(g.relics).toBe(1);
    expect(g.isle.boost).toBeGreaterThan(0);
    const crates = FEST_TIERS.reduce((n, t) => n + (t.crates ?? 0), 0);
    expect(g.isle.plots.filter((lv) => lv > 0).length + g.isle.queue.length).toBe(crates);
    expect(fx.filter((f) => f.k === "fest").length).toBe(FEST_TIERS.length);
    festAdd(g, 10_000);
    expect(g.relics).toBe(1);
    g.seen = Date.parse("2026-12-22T10:00:00Z");
    expect(festNow(g)).toEqual({ week: "2026-12-21", pts: 0, got: 0 });
    fx.length = 0;
  });
  it("gift crates wait on a full island and survive a sail", () => {
    const g = withBest(6);
    g.isle.plots = g.isle.plots.map(() => 1);
    festAdd(g, FEST_TIERS[1]!.at);
    const crates = FEST_TIERS[1]!.crates!;
    expect(g.gifts).toBe(crates);
    g.isle.best = islandDef(g.isle.idx).goal;
    expect(goalMet(g)).toBe(true);
    sail(g);
    expect(g.gifts).toBe(0);
    expect(g.isle.plots.filter((n) => n > 1).length).toBe(crates);
    fx.length = 0;
  });
});

describe("merge isle long-game saves", () => {
  it("accepts old saves without the new fields and rejects broken ones", () => {
    const g = newGame("run", 3, MON);
    const old = JSON.parse(JSON.stringify(g));
    delete old.isle.orders;
    delete old.isle.shipT;
    delete old.isle.delivered;
    expect(validGame(old)).toBe(true);
    tick(old, SHIP_FIRST + 1);
    expect(validGame(JSON.parse(JSON.stringify(old)))).toBe(true);
    expect(validGame({ ...g, mastery: [1, -2] })).toBe(false);
    expect(validGame({ ...g, relics: 1.5 })).toBe(false);
    expect(validGame({ ...g, fest: { week: "2026-12-14", pts: "9", got: 0 } })).toBe(false);
    expect(validGame({ ...g, fest: { week: "2026-12-14", pts: 9, got: FEST_TIERS.length + 1 } })).toBe(false);
    expect(validGame({ ...g, isle: { ...g.isle, orders: [{ lv: 0, pearls: 0 }] } })).toBe(false);
    expect(validGame({ ...g, mastery: [0, 0, 3], relics: 2, fest: { week: "2026-12-14", pts: 50, got: 0 } })).toBe(true);
    fx.length = 0;
  });
});
