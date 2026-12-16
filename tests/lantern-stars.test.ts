import { describe, expect, it } from "vitest";
import { stats } from "../src/games/lantern-night/content";
import type { Meta } from "../src/games/lantern-night/meta";
import { buyStar, loadout, starCost, starReady, trinketRank, undoStar } from "../src/games/lantern-night/loadout";
import { SHARD_BOSSES, bossShard, payBossShards } from "../src/games/lantern-night/stages";
import { STARS, TRINKETS, TRINKET_TOP, starRerolls, sv, tl, trinketById, trinketText } from "../src/games/lantern-night/trinkets";
import { newWorld, type World } from "../src/games/lantern-night/world";

function fresh(over: Partial<Meta> = {}): Meta {
  return {
    embers: 0,
    shop: {},
    forks: {},
    trk: {},
    worn: [],
    seenT: [],
    feats: [],
    dawns: {},
    miles: {},
    night1: false,
    mxp: {},
    depth: { shards: 0, stars: {}, chests: [], old: [], cal: { day: "", lamps: 0 }, season: { key: "", pts: 0 }, sflames: [], titles: [], worn: {} },
    ...over,
  } as Meta;
}

describe("Lantern Night starred trinkets", () => {
  it("counts stars only on top of rank 3", () => {
    const m = fresh({ trk: { thimble: 2, bead: 3 }, depth: { shards: 0, stars: { thimble: 2, bead: 2 }, chests: [], old: [], cal: { day: "", lamps: 0 }, season: { key: "", pts: 0 }, sflames: [], titles: [], worn: {} } });
    expect(trinketRank(m, "thimble")).toBe(2);
    expect(trinketRank(m, "bead")).toBe(5);
  });

  it("keeps the rank 3 rule and adds a second part from rank 4", () => {
    const bead = trinketById("bead")!;
    expect(trinketText(bead, 3)).toBe("Hearts heal 30 HP more.");
    expect(trinketText(bead, 4)).toBe("Hearts heal 30 HP more. Starred: +10 Max HP.");
    expect(trinketText(bead, 5)).toBe("Hearts heal 30 HP more. Starred: +20 Max HP.");
    for (const t of TRINKETS) expect(STARS[t.id].v[1]).toBeGreaterThan(STARS[t.id].v[0]);
  });

  it("changes nothing for a run below rank 4", () => {
    const plain = stats("wren", {}, {});
    const r3 = stats("wren", {}, Object.fromEntries(TRINKETS.map((t) => [`t:${t.id}`, 3])));
    expect(r3).toEqual(plain);
    expect(sv({ "t:bead": 3 }, "bead")).toBe(0);
    expect(tl({ "t:bead": 9 }, "bead")).toBe(TRINKET_TOP);
  });

  it("adds each starred stat once", () => {
    const plain = stats("wren", {}, {});
    const s = stats("wren", {}, { "t:bead": 5, "t:locket": 4, "t:sunpin": 5 });
    expect(s.maxHp).toBe(plain.maxHp + 20);
    expect(s.armor).toBe(plain.armor + 1);
    expect(s.haste).toBeCloseTo(plain.haste * 0.94);
    expect(starRerolls({ "t:purse": 5 })).toBe(2);
    const w = newWorld("dusk", "wren", 0, 1, { "t:purse": 4 }, 10, 1);
    const w0 = newWorld("dusk", "wren", 0, 1, {}, 10, 1);
    expect(w.rerolls).toBe(w0.rerolls + 1);
  });

  it("buys stars with shards and gold, and undoes a failed save", () => {
    const m = fresh({ embers: 2000, trk: { thimble: 3 }, depth: { shards: 100, stars: {}, chests: [], old: [], cal: { day: "", lamps: 0 }, season: { key: "", pts: 0 }, sflames: [], titles: [], worn: {} } });
    expect(starCost(3)).toEqual({ shards: 30, gold: 600 });
    expect(starCost(4)).toEqual({ shards: 60, gold: 1200 });
    const paid = buyStar(m, "thimble")!;
    expect(trinketRank(m, "thimble")).toBe(4);
    expect([m.depth.shards, m.embers]).toEqual([70, 1400]);
    expect(starReady(m, "thimble")).toBe(true);
    expect(buyStar(m, "thimble")).toEqual({ shards: 60, gold: 1200 });
    expect(trinketRank(m, "thimble")).toBe(5);
    expect(buyStar(m, "thimble")).toBeNull();
    undoStar(m, "thimble", { shards: 60, gold: 1200 });
    undoStar(m, "thimble", paid);
    expect(m.depth.stars).toEqual({});
    expect([m.depth.shards, m.embers]).toEqual([100, 2000]);
    expect(buyStar(fresh({ embers: 9999, trk: { bead: 2 }, depth: { shards: 999, stars: {}, chests: [], old: [], cal: { day: "", lamps: 0 }, season: { key: "", pts: 0 }, sflames: [], titles: [], worn: {} } }), "bead")).toBeNull();
    expect(buyStar(fresh({ embers: 599, trk: { bead: 3 }, depth: { shards: 999, stars: {}, chests: [], old: [], cal: { day: "", lamps: 0 }, season: { key: "", pts: 0 }, sflames: [], titles: [], worn: {} } }), "bead")).toBeNull();
  });

  it("caps worn ranks for Long Shadow", () => {
    const m = fresh({ trk: { thimble: 3 }, worn: ["thimble"], depth: { shards: 0, stars: { thimble: 2 }, chests: [], old: [], cal: { day: "", lamps: 0 }, season: { key: "", pts: 0 }, sflames: [], titles: [], worn: {} } });
    expect(loadout(m)["t:thimble"]).toBe(5);
    expect(loadout(m, undefined, 3)["t:thimble"]).toBe(3);
  });

  it("pays boss shards for Survival at difficulty 3 and up", () => {
    expect([bossShard(2), bossShard(3), bossShard(6), bossShard(10)]).toEqual([0, 1, 2, 3]);
    const run = (mode: string, moon: number, bosses: number) => ({ mode, moon, bosses }) as unknown as World;
    const m = fresh();
    expect(payBossShards(m, run("dusk", 2, 3))).toBeNull();
    expect(payBossShards(m, run("shadow", 9, 3))).toBeNull();
    expect(payBossShards(m, run("daily", 9, 3))).toBeNull();
    expect(payBossShards(m, run("dusk", 9, 0))).toBeNull();
    expect(payBossShards(m, run("dusk", 6, 3))?.[1]).toMatch(/^\+6 from 3 bosses \(6 held\)/);
    payBossShards(m, run("dusk", 9, 12));
    expect(m.depth.shards).toBe(6 + 3 * SHARD_BOSSES);
  });
});
