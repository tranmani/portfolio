import { describe, expect, it } from "vitest";
import { stats } from "../src/games/lantern-night/content";
import {
  MASTERY_KEY, MASTERY_MAX, XP_MAX, XP_TOTAL, cleanXp, flamesAt, gainMastery, levelGold, progressOf, runXp, tierOf, xpFor,
} from "../src/games/lantern-night/mastery";
import { loadout } from "../src/games/lantern-night/loadout";
import { loadMeta, storeMeta, syncMeta } from "../src/games/lantern-night/meta";
import { load, save } from "../src/games/core/store";

describe("Lantern Night keeper mastery", () => {
  it("takes months, not days: at least 40 perfect runs and about 50 to 80 typical ones", () => {
    expect(XP_TOTAL).toBe(xpFor(MASTERY_MAX));
    expect(XP_TOTAL / XP_MAX).toBeGreaterThanOrEqual(40);
    // A typical run earns 150 to 250 XP: wins at low difficulty, losses and capped wins mixed.
    expect(XP_TOTAL / 250).toBeGreaterThanOrEqual(45);
    expect(XP_TOTAL / 150).toBeLessThanOrEqual(85);
  });

  it("gives no XP to a run under a minute, and clamps the rest", () => {
    expect(runXp(900, 59)).toBe(0);
    expect(runXp(3, 60)).toBe(10);
    expect(runXp(481.7, 300)).toBe(240);
    expect(runXp(5000, 900)).toBe(XP_MAX);
  });

  it("walks the levels by the curve and stops at 30", () => {
    expect(progressOf(0)).toEqual({ level: 1, into: 0, need: 65 });
    expect(progressOf(65)).toEqual({ level: 2, into: 0, need: 90 });
    expect(progressOf(XP_TOTAL - 1).level).toBe(MASTERY_MAX - 1);
    expect(progressOf(XP_TOTAL * 3)).toEqual({ level: MASTERY_MAX, into: 0, need: 0 });
  });

  it("pays every level crossed, with tiers, flames and the frame on their levels", () => {
    const mxp = { wren: xpFor(9) };
    const g = gainMastery(mxp, "wren", xpFor(11) - xpFor(9));
    expect([g.from, g.to]).toEqual([9, 11]);
    expect(g.gold).toBe(levelGold(10) + levelGold(11));
    expect(g.gold).toBe(125);
    expect(g.tiers).toEqual([1]);
    expect(g.flames).toEqual([]);
    const top = gainMastery({ ivy: xpFor(24) }, "ivy", XP_TOTAL);
    expect(top.to).toBe(MASTERY_MAX);
    expect(top.flames).toEqual(["jade"]);
    expect(top.tiers).toEqual([3]);
    expect(top.frame).toBe(true);
    expect(top.xp).toBe(XP_TOTAL - xpFor(24));
    expect(flamesAt(15)).toEqual(["rose", "moon"]);
    expect([tierOf(9), tierOf(10), tierOf(29), tierOf(30)]).toEqual([0, 1, 2, 3]);
  });

  it("adds the stat only to runs that carry the tier, so the races stay equal", () => {
    expect(stats("wren", {}, { [MASTERY_KEY]: 3 }).area - stats("wren", {}, {}).area).toBeCloseTo(0.12);
    expect(stats("bram", {}, { [MASTERY_KEY]: 2 }).maxHp - stats("bram", {}, {}).maxHp).toBe(20);
    const meta = loadMeta();
    meta.mxp = { oren: xpFor(20) };
    expect(loadout(meta, "oren")[MASTERY_KEY]).toBe(2);
    expect(loadout(meta, "wren")[MASTERY_KEY]).toBeUndefined();
    expect(loadout(meta)[MASTERY_KEY]).toBeUndefined();
  });

  it("keeps XP out of the profile record, so a page from before mastery cannot erase it", () => {
    const g = globalThis as { localStorage?: unknown };
    const store = new Map<string, string>();
    g.localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
    const meta = loadMeta();
    meta.mxp = { sable: 400 };
    meta.embers = 7;
    storeMeta(meta);
    expect(load<Record<string, unknown>>("lantern-night:meta", {}).mxp).toBeUndefined();
    // An older page rewrites the profile with only the fields it knows.
    save("lantern-night:meta", { ...load<Record<string, unknown>>("lantern-night:meta", {}), embers: 9 });
    const back = loadMeta();
    expect(back.embers).toBe(9);
    expect(back.mxp).toEqual({ sable: 400 });
    // Another tab raises the XP; a gold save here, with no XP change, leaves it alone.
    save("lantern-night:mastery", { sable: 900 });
    back.embers = 11;
    storeMeta(back);
    expect(load<Record<string, number>>("lantern-night:mastery", {}).sable).toBe(900);
    // XP stored in another order than the keepers' is no change from another tab.
    save("lantern-night:mastery", { sable: 50, wren: 70 });
    const fresh = loadMeta();
    fresh.embers = 3;
    storeMeta(fresh);
    expect(syncMeta(fresh)).toBe(false);
    // Storage full for the profile: the XP write is taken back, so XP never lands without its gold.
    const ls = g.localStorage as { setItem: (k: string, v: string) => void };
    const put = ls.setItem;
    ls.setItem = (k: string, v: string) => {
      if (k.endsWith(":lantern-night:meta")) throw new Error("quota");
      put(k, v);
    };
    fresh.mxp = { sable: 50, wren: 999 };
    fresh.embers = 100;
    storeMeta(fresh);
    expect(load<Record<string, number>>("lantern-night:mastery", {}).wren).toBe(70);
    ls.setItem = put;
    storeMeta(fresh);
    expect(load<Record<string, number>>("lantern-night:mastery", {}).wren).toBe(999);
    expect(load<Record<string, number>>("lantern-night:meta", {}).embers).toBe(100);
    delete g.localStorage;
  });

  it("keeps only well-formed XP from a stored profile", () => {
    expect(cleanXp({ wren: 120.6, oren: -4, bram: "9", ivy: XP_TOTAL + 50, nobody: 3 }, ["wren", "oren", "bram", "ivy", "sable"])).toEqual({ wren: 120, ivy: XP_TOTAL });
    expect(cleanXp([1, 2], ["wren"])).toEqual({});
  });
});
