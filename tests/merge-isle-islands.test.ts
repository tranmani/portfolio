import { describe, expect, it } from "vitest";
import { ISLANDS, OPEN_ORDER, islandDef } from "../src/games/merge-isle/content";
import { CHAIN_GAP, DIG_MAX, ICE_HP, SUN_GAP, SUN_MULT, iceAt, neighbours, plotNote } from "../src/games/merge-isle/islands";
import { emptyPlot, fx, income, isOpen, lavaPlots, levelIncome, merge, move, newGame, newIsle, openCount, tick, validGame } from "../src/games/merge-isle/rules";
import type { Fx, Game } from "../src/games/merge-isle/state";

/** A run game standing on island idx with an empty island. */
function on(idx: number, mode: "run" | "daily" = "run"): Game {
  const g = newGame(mode, 3);
  g.isle = newIsle(g, idx);
  fx.length = 0;
  return g;
}

/** Puts two buildings of level lv on a and b and merges a into b. */
function mergeAt(g: Game, a: number, b: number, lv = 1): boolean {
  g.isle.plots[a] = lv;
  g.isle.plots[b] = lv;
  return merge(g, a, b);
}

const took = (k: Fx["k"]) => fx.filter((f) => f.k === k);

describe("merge isle island mechanics", () => {
  it("gives every charted island after the first its own mechanic, and far isles two", () => {
    const kinds = ISLANDS.slice(1).map((d) => [...(d.features ?? []), d.fewer ? "lava" : ""].filter(Boolean).join("+"));
    expect(kinds.every(Boolean)).toBe(true);
    expect(new Set(kinds).size).toBe(kinds.length);
    for (let i = ISLANDS.length; i < ISLANDS.length * 2; i++) {
      const d = islandDef(i);
      expect((d.features?.length ?? 0) + (d.fewer ? 1 : 0)).toBeGreaterThanOrEqual(2);
      expect(d.twist).toMatch(/Uncharted waters/);
      expect(islandDef(i)).toBe(d);
    }
  });

  it("freezes buildings on Frost Isle that merges beside them thaw", () => {
    const g = on(2);
    const ice = g.isle.ice!;
    expect(ice).toHaveLength(4);
    expect(ice.map((c) => c.lv)).toEqual([4, 5, 6, 7]);
    const c = ice[0]!;
    // Frozen plots are neither empty nor a place to move to.
    for (let k = 0; k < openCount(g.isle); k++) g.isle.plots[OPEN_ORDER[k]!] = iceAt(g.isle, OPEN_ORDER[k]!) ? 0 : 1;
    expect(emptyPlot(g.isle)).toBe(-1);
    g.isle.plots.fill(0);
    g.isle.plots[OPEN_ORDER[0]!] = 1;
    expect(move(g, OPEN_ORDER[0]!, c.p)).toBe(false);
    expect(plotNote(g.isle, c.p)).toMatch(/frozen in ice/);

    const n = neighbours(c.p).find((q) => isOpen(g.isle, q) && !iceAt(g.isle, q))!;
    const m = OPEN_ORDER.find((q) => q !== n && isOpen(g.isle, q) && !iceAt(g.isle, q))!;
    expect(mergeAt(g, m, n)).toBe(true);
    expect(iceAt(g.isle, c.p)?.hp).toBe(ICE_HP - 1);
    expect(took("crack").some((f) => f.k === "crack" && f.at === c.p)).toBe(true);
    expect(mergeAt(g, m, n, 2)).toBe(true);
    expect(iceAt(g.isle, c.p)).toBeUndefined();
    expect(g.isle.plots[c.p]).toBe(c.lv);
    expect(g.isle.best).toBeGreaterThanOrEqual(c.lv);
    expect(took("thaw").some((f) => f.k === "thaw" && f.at === c.p && f.lv === c.lv)).toBe(true);
  });

  it("chains quick merges on Palm Cove, pays more per link, and lets the chain fade", () => {
    const g = on(1);
    const [a, b, c, d] = OPEN_ORDER as number[];
    mergeAt(g, a!, b!);
    expect(took("chain")).toHaveLength(0);
    const before = g.isle.coins;
    mergeAt(g, c!, d!);
    const link = took("chain")[0] as Extract<Fx, { k: "chain" }>;
    expect(link.links).toBe(2);
    expect(g.isle.coins - before).toBeCloseTo(link.n, 6);
    tick(g, CHAIN_GAP + 0.1);
    fx.length = 0;
    mergeAt(g, a!, b!);
    expect(took("chain")).toHaveLength(0);
    // The Merge Crew's merges never chain.
    fx.length = 0;
    g.isle.plots[c!] = 1;
    g.isle.plots[d!] = 1;
    merge(g, c!, d!, true);
    expect(took("chain")).toHaveLength(0);
  });

  it("marks dig spots on Shroom Hollow that a merge onto them digs up", () => {
    const g = on(3);
    tick(g, 0.1);
    const digs = g.isle.digs!;
    expect(digs).toHaveLength(DIG_MAX);
    expect(new Set(digs).size).toBe(DIG_MAX);
    const spot = digs[0]!;
    expect(plotNote(g.isle, spot)).toMatch(/dig spot/);
    const from = OPEN_ORDER.find((q) => q !== spot && isOpen(g.isle, q))!;
    const pearls = g.pearls;
    const gifts = g.gifts ?? 0;
    const coins = g.isle.coins;
    fx.length = 0;
    mergeAt(g, from, spot);
    expect(g.isle.digs).not.toContain(spot);
    const got = took("dig");
    expect(got).toHaveLength(1);
    // Exactly one reward came out: Pearls, a crate (already placed on the island) or coins.
    const what = (got[0] as Extract<Fx, { k: "dig" }>).what;
    if (what === "pearls") expect(g.pearls).toBeGreaterThan(pearls);
    if (what === "crate") expect(took("spawn").length + (g.gifts ?? 0) - gifts).toBeGreaterThan(0);
    if (what === "coins") expect(g.isle.coins).toBeGreaterThan(coins);
    // A new spot turns up in time.
    tick(g, 41);
    expect(g.isle.digs).toHaveLength(DIG_MAX);
  });

  it("never pays Pearls from a dig in Island Rush", () => {
    for (let seed = 0; seed < 40; seed++) {
      const g = on(3, "daily");
      g.rng = seed * 7919;
      tick(g, 0.1);
      const spot = g.isle.digs![0]!;
      mergeAt(g, OPEN_ORDER.find((q) => q !== spot && isOpen(g.isle, q))!, spot);
      expect(g.pearls).toBe(0);
    }
    fx.length = 0;
  });

  it("cools Ember Isle's lava into land after merges beside it", () => {
    const g = on(4);
    expect(lavaPlots(g.isle)).toHaveLength(4);
    const open = openCount(g.isle);
    const lava = lavaPlots(g.isle);
    const b = OPEN_ORDER.slice(0, open).find((q) => neighbours(q).some((n) => lava.includes(n)))!;
    const a = OPEN_ORDER.slice(0, open).find((q) => q !== b)!;
    for (let k = 0; k < 2; k++) mergeAt(g, a, b, k + 1);
    expect(plotNote(g.isle, lava[0]!)).toMatch(/One more merge beside any lava will cool this tile/);
    expect(plotNote(g.isle, lava[1]!)).toMatch(/1 other tile cools first/);
    mergeAt(g, a, b, 3);
    expect(took("cool")).toHaveLength(1);
    expect(openCount(g.isle)).toBe(open + 1);
    expect(lavaPlots(g.isle)).toHaveLength(3);
    expect(isOpen(g.isle, lava[0]!)).toBe(true);
    fx.length = 0;
  });

  it("lights two plots on Cloud Isle that earn five times as much, then moves the sun", () => {
    const g = on(5);
    tick(g, 0.1);
    const sun = [...g.isle.sun!];
    expect(sun).toHaveLength(2);
    g.isle.plots[sun[0]!] = 3;
    const shade = OPEN_ORDER.find((q) => isOpen(g.isle, q) && !sun.includes(q))!;
    const lit = income(g, false);
    g.isle.plots[sun[0]!] = 0;
    g.isle.plots[shade] = 3;
    expect(lit / income(g, false)).toBeCloseTo(SUN_MULT, 6);
    expect(lit).toBeGreaterThan(levelIncome(3));
    fx.length = 0;
    tick(g, SUN_GAP);
    expect(took("sun")).toHaveLength(1);
    expect(g.isle.sun!.some((p) => sun.includes(p))).toBe(false);
    fx.length = 0;
  });

  it("loads saves from before the mechanics and refuses broken mechanics", () => {
    const g = on(2);
    tick(g, 1);
    expect(validGame(JSON.parse(JSON.stringify(g)))).toBe(true);
    const old = JSON.parse(JSON.stringify(g));
    delete old.isle.ice;
    expect(validGame(old)).toBe(true);
    // The old save gets its frozen buildings back, but only on plots nothing stands on.
    old.isle.plots[old.isle.ice?.[0]?.p ?? g.isle.ice![0]!.p] = 3;
    tick(old as Game, 0.1);
    expect(old.isle.ice).toHaveLength(3);
    expect(validGame(old)).toBe(true);
    const bad = (f: (x: Game) => void) => {
      const x = JSON.parse(JSON.stringify(g)) as Game;
      f(x);
      return validGame(x);
    };
    expect(bad((x) => (x.isle.ice![0]!.hp = 0))).toBe(false);
    expect(bad((x) => (x.isle.plots[x.isle.ice![0]!.p] = 2))).toBe(false);
    expect(bad((x) => (x.isle.digs = [99]))).toBe(false);
    expect(bad((x) => (x.isle.sun = [1.5]))).toBe(false);
    expect(bad((x) => (x.isle.cooled = -1))).toBe(false);
    fx.length = 0;
  });

  it("plays a far isle the same after a save", () => {
    const g = on(7);
    tick(g, 30);
    const back = JSON.parse(JSON.stringify(g)) as Game;
    for (const x of [g, back]) {
      for (let s = 0; s < 120; s++) {
        tick(x, 1);
        for (let k = 0; k < 4; k++) {
          const p = emptyPlot(x.isle);
          if (p >= 0) x.isle.plots[p] = 1;
        }
      }
    }
    expect(back).toEqual(g);
    fx.length = 0;
  });
});
