import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { allChests, chestFact, oldMeadowWins, chestState, openChest, readyChests, stageChest, stageStars, stageTotals, STAGE_COUNT } from "../src/games/lantern-night/stages";
import { cleanDepth } from "../src/games/lantern-night/depth";
import { loadMeta, storeMeta, syncMeta } from "../src/games/lantern-night/meta";
import { load, save } from "../src/games/core/store";
import type { World } from "../src/games/lantern-night/world";

describe("Lantern Night stage map", () => {
  const g = globalThis as { localStorage?: unknown };
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    g.localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
  });
  afterEach(() => {
    delete g.localStorage;
  });

  it("has 66 stages whose chests grow with the Night and the difficulty", () => {
    expect(STAGE_COUNT).toBe(66);
    expect(stageChest(1, 0)).toEqual({ gold: 35, shards: 0 });
    expect(stageChest(2, 2)).toEqual({ gold: 75, shards: 0 });
    expect(stageChest(2, 3)).toEqual({ gold: 90, shards: 2 });
    expect(stageChest(6, 10)).toEqual({ gold: 235, shards: 9 });
    expect(allChests()).toEqual({ gold: 8910, shards: 264 });
  });

  it("counts a stage's lit lanterns as its stars", () => {
    expect(stageStars({}, 1, 0)).toBe(0);
    expect(stageStars({ "1:0": 1 }, 1, 0)).toBe(1);
    expect(stageStars({ "1:0": 3 }, 1, 0)).toBe(2);
    expect(stageStars({ "1:0": 7 }, 1, 0)).toBe(3);
    expect(stageStars({ "1:0": 7 }, 1, 1)).toBe(0);
  });

  it("readies a chest at the first win and pays it once", () => {
    const meta = loadMeta();
    meta.miles = { "2:3": 7, "1:0": 3, "1:1": 4 };
    expect(chestState(meta, 2, 3)).toBe("ready");
    expect(chestState(meta, 1, 0)).toBe("shut");
    expect(readyChests(meta)).toEqual([[1, 1], [2, 3]]);
    const gold = meta.embers;
    expect(openChest(meta, 2, 3)).toEqual({ gold: 90, shards: 2 });
    expect(meta.embers).toBe(gold + 90);
    expect(meta.depth.shards).toBe(2);
    expect(chestState(meta, 2, 3)).toBe("open");
    expect(openChest(meta, 2, 3)).toBeNull();
    expect(openChest(meta, 1, 0)).toBeNull();
    expect(stageTotals(meta)).toEqual({ stars: 6, opened: 1, ready: 1 });
  });

  it("credits an old save's Meadow wins that its difficulty unlock proves, and keeps them", () => {
    expect(oldMeadowWins({ moon: 4, miles: { "2:1": 4 }, night1: false, feats: [] })).toEqual([]);
    // The top difficulty raises nothing; its feat proves the win.
    expect(oldMeadowWins({ moon: 10, miles: {}, night1: true, feats: ["moon10"] })).toHaveLength(11);
    expect(oldMeadowWins({ moon: 10, miles: { "3:10": 4 }, night1: true, feats: ["moon10"] })).toHaveLength(10);
    // Difficulty 1 is explained by the Mistbridge win; 0, 2 and 3 can only be Meadow wins.
    save("lantern-night:meta", { moon: 4, miles: { "2:1": 4 }, night1: true, dawns: { wren: 5 } });
    const meta = loadMeta();
    expect(meta.depth.old).toEqual(["1:0", "1:2", "1:3"]);
    expect(readyChests(meta)).toEqual([[1, 0], [1, 2], [1, 3], [2, 1]]);
    expect(chestState(meta, 1, 4)).toBe("shut");
    expect(stageStars(meta.miles, 1, 0)).toBe(0);
    // A later win at difficulty 3 elsewhere does not take the Meadow chest away.
    meta.miles["2:3"] = 4;
    expect(chestState(meta, 1, 3)).toBe("ready");
    storeMeta(meta);
    expect(load<Record<string, unknown>>("lantern-night:depth", {}).old).toEqual(["1:0", "1:2", "1:3"]);
    expect(loadMeta().depth.old).toEqual(["1:0", "1:2", "1:3"]);
  });

  it("names a later Night's chest at the run's end", () => {
    const meta = loadMeta();
    meta.miles = { "4:2": 4 };
    expect(chestFact(meta, { mode: "dusk", dawn: true, night: 4, moon: 2 } as unknown as World)?.[1]).toContain("Night 4 at difficulty 2");
    expect(chestFact(meta, { mode: "daily", dawn: true, moon: 2 } as unknown as World)).toBeNull();
  });

  it("says at the run's end that a first win's chest waits", () => {
    const meta = loadMeta();
    meta.miles = { "3:4": 4 };
    const w = { mode: "dusk", dawn: true, night: 3, moon: 4 } as unknown as World;
    expect(chestFact(meta, w)?.[1]).toContain("Night 3 at difficulty 4 cleared");
    expect(chestFact(meta, { ...w, dawn: false } as unknown as World)).toBeNull();
    expect(chestFact(meta, { ...w, mode: "endless" } as unknown as World)).toBeNull();
    openChest(meta, 3, 4);
    expect(chestFact(meta, w)).toBeNull();
  });

  it("keeps shards and chests beside the profile, and keeps fields from newer pages", () => {
    save("lantern-night:depth", { shards: 4, chests: ["1:0"], later: { x: 1 } });
    const meta = loadMeta();
    expect(meta.depth).toEqual({ shards: 4, stars: {}, chests: ["1:0"], old: [], cal: { day: "", lamps: 0 }, season: { key: "", pts: 0 }, sflames: [], titles: [], worn: {} });
    // An empty migration answer is not a change on its own.
    expect(storeMeta(meta)).toBe(true);
    expect(load<Record<string, unknown>>("lantern-night:depth", {}).old).toBeUndefined();
    meta.miles = { "1:1": 4 };
    openChest(meta, 1, 1);
    storeMeta(meta);
    expect(load<Record<string, unknown>>("lantern-night:meta", {}).depth).toBeUndefined();
    expect(load<Record<string, unknown>>("lantern-night:depth", {})).toEqual({ shards: 4, stars: {}, chests: ["1:0", "1:1"], old: [], cal: { day: "", lamps: 0 }, season: { key: "", pts: 0 }, sflames: [], titles: [], worn: {}, later: { x: 1 } });
    // Stored once something else in the record changed: harmless, the same list a reload works out.
    expect(syncMeta(meta)).toBe(false);
    // A page from before the map rewrites the profile; the chests stay.
    save("lantern-night:meta", { ...load<Record<string, unknown>>("lantern-night:meta", {}), embers: 1 });
    expect(loadMeta().depth.chests).toEqual(["1:0", "1:1"]);
  });

  it("takes the chest back when the profile with its gold cannot be saved", () => {
    const meta = loadMeta();
    meta.miles = { "1:5": 4 };
    storeMeta(meta);
    const ls = g.localStorage as { setItem: (k: string, v: string) => void };
    const put = ls.setItem;
    ls.setItem = (k: string, v: string) => {
      if (k.endsWith(":lantern-night:meta")) throw new Error("quota");
      put(k, v);
    };
    openChest(meta, 1, 5);
    expect(storeMeta(meta)).toBe(false);
    expect(cleanDepth(load("lantern-night:depth", {})).chests).toEqual([]);
    ls.setItem = put;
    expect(storeMeta(meta)).toBe(true);
    expect(cleanDepth(load("lantern-night:depth", {})).chests).toEqual(["1:5"]);
  });

  it("drops malformed stored values", () => {
    expect(cleanDepth({ shards: -3, stars: { bead: 2, map: 3, nope: 1, ink: 1.5, hook: 1 }, chests: ["1:0", "x", 4, "1:0"], old: ["1:2", "no"] })).toEqual({ shards: 0, stars: { bead: 2, nope: 1, hook: 1 }, chests: ["1:0"], old: ["1:2"], cal: { day: "", lamps: 0 }, season: { key: "", pts: 0 }, sflames: [], titles: [], worn: {} });
    expect(cleanDepth("junk")).toEqual({ shards: 0, stars: {}, chests: [], old: null, cal: { day: "", lamps: 0 }, season: { key: "", pts: 0 }, sflames: [], titles: [], worn: {} });
    expect(cleanDepth({ shards: 7.8 })).toEqual({ shards: 7, stars: {}, chests: [], old: null, cal: { day: "", lamps: 0 }, season: { key: "", pts: 0 }, sflames: [], titles: [], worn: {} });
  });
});
