import { describe, expect, it } from "vitest";
import { BIOMES, CARDS, GARDENERS, OBSERVATORY, WONDERS, biomeDef, starlightFor, tilesFor, type CardId } from "../src/games/worldseed/content";
import { shapeFor, terrainFor } from "../src/games/worldseed/planet";
import { canPlay, costOf, endSeason, fxQueue, gainIf, play, seasonYield, spots } from "../src/games/worldseed/rules";
import { buy, forge, lastWorld, newVoyage, settle, skipTool, stageName, type Setup } from "../src/games/worldseed/voyage";
import type { Voyage } from "../src/games/worldseed/state";
import { ALL_VAULT, playVoyage } from "./worldseed-bot";

const setup = (o: Partial<Setup> = {}): Setup => ({ mode: "run", seed: 42, gardener: "wren", bloomLv: 0, obs: {}, vault: [], ...o });

describe("worldseed planets", () => {
  it("builds closed tile spheres with symmetric neighbours", () => {
    for (const n of [tilesFor(0), tilesFor(4), tilesFor(8), tilesFor(20)]) {
      const s = shapeFor(n * 31 + 7, n);
      expect(s.n).toBe(n);
      expect(s.nb).toHaveLength(n);
      for (let i = 0; i < n; i++) {
        const nb = s.nb[i]!;
        expect(nb.length).toBeGreaterThanOrEqual(3);
        expect(nb.length).toBeLessThanOrEqual(8);
        expect(nb).not.toContain(i);
        for (const j of nb) expect(s.nb[j]).toContain(i);
        const l = Math.hypot(s.pos[i * 3]!, s.pos[i * 3 + 1]!, s.pos[i * 3 + 2]!);
        expect(l).toBeCloseTo(1, 5);
        expect(s.poly[i]!.length).toBe(nb.length);
      }
    }
  });
  it("gives every biome some ground for a pioneer", () => {
    for (const b of BIOMES) {
      const t = terrainFor(shapeFor(99, tilesFor(0)), b, 99);
      const pioneer = t.filter((x) => x === "rock" || x === "ice" || x === "ash" || x === "water" || x === "sand").length;
      expect(pioneer, b.id).toBeGreaterThan(t.length / 3);
    }
  });
  it("is the same planet for the same seed", () => {
    const a = newVoyage(setup({ seed: 5 }));
    const b = newVoyage(setup({ seed: 5 }));
    expect(a.world!.terrain).toEqual(b.world!.terrain);
    expect(a.hand).toEqual(b.hand);
  });
});

describe("worldseed rules", () => {
  it("starts a voyage on a fresh world with a hand and sun", () => {
    const v = newVoyage(setup());
    expect(v.step).toBe("world");
    expect(v.world!.season).toBe(1);
    expect(v.hand.length).toBeGreaterThan(0);
    expect(v.sun).toBeGreaterThan(0);
    expect(stageName(v)).toMatch(/1/);
  });
  it("only lights tiles where a card can grow, and gainIf matches the real yield change", () => {
    const v = newVoyage(setup({ seed: 77 }));
    for (let k = 0; k < v.hand.length; k++) {
      const c = v.bag[v.hand[k]!]!;
      for (const i of spots(v, c)) expect(canPlay(v, c, i)).toBe(true);
    }
    const k = v.hand.findIndex((idx) => spots(v, v.bag[idx]!).length > 0 && costOf(v, v.bag[idx]!) <= v.sun && v.bag[idx]!.id !== "compost");
    expect(k).toBeGreaterThanOrEqual(0);
    const c = v.bag[v.hand[k]!]!;
    const i = spots(v, c)[0]!;
    const before = seasonYield(v).total;
    const gain = gainIf(v, c, i);
    expect(play(v, k, i)).toBe(true);
    expect(seasonYield(v).total - before).toBe(gain);
  });
  it("refuses a card with too little sun or on a wrong tile", () => {
    const v = newVoyage(setup({ seed: 3 }));
    const k = v.hand.findIndex((idx) => v.bag[idx]!.id === "moss");
    if (k >= 0) {
      const c = v.bag[v.hand[k]!]!;
      const bare = v.world!.life.findIndex((p) => !p);
      expect(canPlay(v, c, bare)).toBe(false);
      expect(play(v, k, bare)).toBe(false);
    }
    v.sun = 0;
    const paid = v.hand.findIndex((idx) => costOf(v, v.bag[idx]!) > 0);
    if (paid >= 0) expect(play(v, paid, spots(v, v.bag[v.hand[paid]!]!)[0] ?? -1)).toBe(false);
  });
  it("adds this season's yield to Life when the season ends", () => {
    const v = newVoyage(setup({ seed: 9 }));
    const lichen = v.hand.findIndex((idx) => v.bag[idx]!.id === "lichen" && spots(v, v.bag[idx]!).length);
    if (lichen >= 0) play(v, lichen, spots(v, v.bag[v.hand[lichen]!]!)[0]!);
    const w = v.world!;
    const y = seasonYield(v).total;
    const before = w.total;
    endSeason(v);
    expect(w.total - before).toBeGreaterThanOrEqual(y);
    expect(w.season).toBe(2);
    fxQueue.length = 0;
  });
  it("fails a world whose seasons run out", () => {
    const v = newVoyage(setup({ seed: 11 }));
    const w = v.world!;
    for (let s = 0; s < 30 && !w.failed && !w.bloomed; s++) endSeason(v);
    expect(w.failed).toBe(true);
    settle(v);
    expect(v.step).toBe("lost");
    fxQueue.length = 0;
  });
});

describe("worldseed content", () => {
  it("has unique ids and sane numbers", () => {
    const ids = (xs: readonly { id: string }[]) => new Set(xs.map((x) => x.id)).size === xs.length;
    expect(ids(CARDS)).toBe(true);
    expect(ids(WONDERS)).toBe(true);
    expect(ids(GARDENERS)).toBe(true);
    expect(ids(OBSERVATORY)).toBe(true);
    for (const c of CARDS) {
      expect(c.cost).toBeGreaterThanOrEqual(0);
      expect(c.costPlus).toBeLessThanOrEqual(c.cost);
    }
    for (const g of GARDENERS) for (const id of g.bag) expect(CARDS.some((c) => c.id === (id as CardId))).toBe(true);
    for (const b of BIOMES) expect(biomeDef(b.id)).toBe(b);
  });
  it("pays more Starlight for more worlds, wins, Bloom and the daily", () => {
    expect(starlightFor(3, false, 0, false)).toBeLessThan(starlightFor(5, false, 0, false));
    expect(starlightFor(9, true, 0, false)).toBeGreaterThan(starlightFor(9, false, 0, false));
    expect(starlightFor(9, true, 6, false)).toBeGreaterThan(starlightFor(9, true, 0, false));
    expect(starlightFor(3, true, 0, true)).toBeGreaterThan(starlightFor(3, true, 0, false));
  });
});

describe("worldseed voyages", () => {
  it("plays whole voyages through without breaking", () => {
    for (const g of GARDENERS) {
      for (let s = 1; s <= 3; s++) {
        const r = playVoyage(s * 131 + g.id.length, { gardener: g.id, vault: ALL_VAULT, maxWorlds: 9 });
        expect(r.bloomed).toBeGreaterThanOrEqual(1);
        expect(Number.isFinite(r.score)).toBe(true);
      }
    }
  });
  it("lets a greedy bot win some voyages but not all", () => {
    const res = Array.from({ length: 12 }, (_, i) => playVoyage(500 + i * 37, { gardener: "wren", vault: ALL_VAULT, maxWorlds: 9 }));
    const wins = res.filter((r) => r.won).length;
    expect(wins).toBeGreaterThan(0);
    expect(wins).toBeLessThan(12);
  });
  it("runs a three-world daily", () => {
    const v: Voyage = newVoyage(setup({ mode: "daily", vault: ALL_VAULT }));
    expect(lastWorld(v)).toBe(3);
    const r = playVoyage(2024, { mode: "daily", vault: ALL_VAULT, maxWorlds: 3 });
    expect(r.bloomed).toBeLessThanOrEqual(3);
  });
  it("keeps a played Compost+ out of the reshuffle until the season ends", () => {
    const v = newVoyage(setup({ seed: 5 }));
    const w = v.world!;
    w.life[0] = { id: "lichen", plus: false, blight: false };
    v.bag.push({ id: "compost", plus: true });
    const idx = v.bag.length - 1;
    v.draw = [];
    v.discard = [];
    v.hand = [idx];
    expect(play(v, 0, 0)).toBe(true);
    expect(v.held).toContain(idx);
    expect(v.hand).not.toContain(idx);
    endSeason(v);
    expect(v.held).toEqual([]);
    fxQueue.length = 0;
  });
  it("charges a Waystation forge only once a card is chosen", () => {
    const v = newVoyage(setup({ seed: 6 }));
    v.step = "shop";
    v.dust = 20;
    v.offer = { cards: [], wonders: [], routes: [], shop: [{ kind: "forge", price: 8, sold: false }], free: 0 };
    expect(buy(v, 0)).toBe(true);
    expect(v.step).toBe("forge");
    skipTool(v);
    expect(v.step).toBe("shop");
    expect(v.dust).toBe(20);
    expect(v.offer.shop[0]!.sold).toBe(false);
    expect(buy(v, 0)).toBe(true);
    expect(forge(v, v.bag.findIndex((c) => !c.plus))).toBe(true);
    expect(v.dust).toBe(12);
    expect(v.offer.shop[0]!.sold).toBe(true);
    expect(v.step).toBe("shop");
  });
  it("survives a JSON round trip, as saves do", () => {
    const v = newVoyage(setup({ seed: 8 }));
    const back = JSON.parse(JSON.stringify(v)) as Voyage;
    expect(back).toEqual(v);
    endSeason(back);
    expect(back.world!.season).toBe(2);
    fxQueue.length = 0;
  });
});
