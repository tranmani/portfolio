import { describe, expect, it } from "vitest";
import { newWorld, statsOf, step, snapshot } from "../src/games/lantern-night/sim";
import { K, type World } from "../src/games/lantern-night/world";
import { hurt } from "../src/games/lantern-night/combat";
import { spawn } from "../src/games/lantern-night/spawn";
import { stepPal } from "../src/games/lantern-night/companions";
import { CINDER_EVERY, CREST_EVERY, HUSH_EVERY, HUSH_HOLD, HUSH_R, PALS, cinderBite, palKey, palOf } from "../src/games/lantern-night/pals";
import { featFacts, featRewards, featToast, loadout, newPals, palNow } from "../src/games/lantern-night/loadout";
import type { Meta } from "../src/games/lantern-night/meta";

function fresh(over: Partial<Meta> = {}): Meta {
  return { embers: 0, shop: {}, forks: {}, trk: {}, worn: [], seenT: [], pal: null, seenP: [], feats: [], dawns: {}, miles: {}, night1: false, ...over } as Meta;
}

/** A quiet Survival night with the given companion, nothing spawning on its own. */
function night(id: (typeof PALS)[number]["id"]): World {
  const w = newWorld("dusk", "wren", 0, 1, { [palKey(id)]: 1 }, 7, 1, 1);
  K.st = statsOf(w);
  return w;
}

describe("Lantern Night companions", () => {
  it("are won by their achievement and travel in the loadout only while won", () => {
    const m = fresh({ pal: "hush" });
    expect(palNow(m)).toBeNull();
    expect(palOf(loadout(m))).toBeNull();
    m.feats.push("untouched");
    expect(palNow(m)).toBe("hush");
    expect(loadout(m)[palKey("hush")]).toBe(1);
    expect(newPals(m)).toEqual(["hush"]);
    m.seenP.push("hush");
    expect(newPals(m)).toEqual([]);
  });

  it("each has a distinct achievement that exists", () => {
    const feats = PALS.map((p) => p.feat);
    expect(new Set(feats).size).toBe(PALS.length);
    for (const p of PALS) expect(featRewards(p.feat)).toContain(`${p.name} (companion)`);
    expect(featToast(["k1000"])).toBe("Achievement: Lamplight. Won: Lodestone (trinket), Cinder Moth (companion)");
    expect(featToast(["lvl50"])).toBe("Achievement: Bright soul");
    // Earned as the run ends: shown on the results instead of a toast.
    expect(featFacts([])).toEqual([]);
    expect(featFacts(["untouched"])[0][1]).toContain("Hush Moth (companion)");
  });

  it("the Daily start leaves the companion at home", () => {
    const w = newWorld("daily", "wren", 0, 1, {}, 7, 1, 1);
    stepPal(w, 0.1);
    expect(w.pal).toBeUndefined();
  });

  it("the Gleaner fetches a gem cluster beyond the keeper's reach", () => {
    const w = night("gleaner");
    w.gems.push({ x: 200, y: 0, v: 1, pull: false }, { x: 215, y: 10, v: 1, pull: false }, { x: -400, y: 0, v: 1, pull: false });
    for (let i = 0; i < 120 && w.gems.some((g) => g.x > 150 && !g.pull); i++) stepPal(w, 1 / 60);
    expect(w.gems.filter((g) => g.x > 150).every((g) => g.pull)).toBe(true);
    // Out of its reach: left where it lies.
    expect(w.gems.find((g) => g.x < 0)!.pull).toBe(false);
  });

  it("the Gleaner turns to the next gem when the keeper gathers its target first", () => {
    const w = night("gleaner");
    const near = { x: 150, y: 0, v: 1, pull: false };
    const far = { x: -280, y: 0, v: 1, pull: false };
    w.gems.push(near, far);
    for (let i = 0; i < 90 && w.pal?.gx === undefined; i++) stepPal(w, 1 / 60);
    expect(w.pal!.gx).toBe(150);
    near.pull = true;
    stepPal(w, 1 / 60);
    for (let i = 0; i < 30 && w.pal!.gx !== -280; i++) stepPal(w, 1 / 60);
    expect(w.pal!.gx).toBe(-280);
  });

  it("the Cinder bites the nearest shadow about once a second", () => {
    const w = night("cinder");
    const e = spawn(w, "brute", 80, 0);
    e.hp = e.max = 1e6;
    for (let i = 0; i < 60 * 3; i++) stepPal(w, 1 / 60);
    const bites = Math.round((1e6 - e.hp) / cinderBite(K.st.might, w.level));
    expect(bites).toBeGreaterThanOrEqual(2);
    expect(bites).toBeLessThanOrEqual(3 / CINDER_EVERY + 1);
  });

  it("the Cinder keeps its pace against a far target", () => {
    const w = night("cinder");
    const e = spawn(w, "brute", 190, 0);
    e.hp = e.max = 1e6;
    e.spd = 0;
    for (let i = 0; i < 60 * 6; i++) {
      e.x = 190;
      e.y = 0;
      stepPal(w, 1 / 60);
    }
    const bites = Math.round((1e6 - e.hp) / cinderBite(K.st.might, w.level));
    expect(bites).toBeGreaterThanOrEqual(5);
  });

  it("the Hush pulse slows near shadows and waits while none are near", () => {
    const w = night("hush");
    const far = spawn(w, "wisp", HUSH_R + 60, 0);
    for (let i = 0; i < 120; i++) stepPal(w, 1 / 60);
    expect(far.slow ?? 0).toBe(0);
    expect(w.pal!.cd).toBe(0);
    const near = spawn(w, "wisp", HUSH_R - 20, 0);
    stepPal(w, 1 / 60);
    expect(near.slow).toBe(HUSH_HOLD);
    expect(far.slow ?? 0).toBe(0);
    expect(w.pal!.cd).toBe(HUSH_EVERY);
  });

  it("the Crest takes one hit, then needs its full wait", () => {
    const w = night("crest");
    stepPal(w, 1 / 60);
    const hp = w.hp;
    hurt(w, 20, null);
    expect(w.hp).toBe(hp);
    w.inv = 0;
    hurt(w, 20, null);
    expect(w.hp).toBeLessThan(hp);
    w.inv = 0;
    for (let i = 0; i < 60 * CREST_EVERY + 2; i++) stepPal(w, 1 / 60);
    const before = w.hp;
    hurt(w, 20, null);
    expect(w.hp).toBe(before);
  });

  it("a reloaded run flies the same as one never stopped", () => {
    // The Weekly's reload keeps everything in flight, so the run and its copy match exactly.
    // (The Weekly itself never carries a companion; one is put in here to test the save.)
    const a = newWorld("weekly", "oren", 0, 7, { [palKey("cinder")]: 1 }, 7, 1, 1);
    for (let i = 0; i < 60 * 40; i++) step(a, 1 / 60, 0, 0);
    const b: World = JSON.parse(JSON.stringify(snapshot(a)));
    for (let i = 0; i < 60 * 20; i++) {
      step(a, 1 / 60, 1, 0);
      step(b, 1 / 60, 1, 0);
    }
    expect(b.pal).toEqual(a.pal);
    expect(b.kills).toBe(a.kills);
    expect(b.hp).toBe(a.hp);
  });
});
