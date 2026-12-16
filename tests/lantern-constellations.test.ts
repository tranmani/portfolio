import { describe, expect, it } from "vitest";
import { K, newWorld, openChest, snapshot, statsOf, step, takeRelic, weaponNow, withRng, type World } from "../src/games/lantern-night/sim";
import { spawn } from "../src/games/lantern-night/spawn";
import { offerPool } from "../src/games/lantern-night/content";
import { STAR_DMG, STAR_GEN, bossOwed, inStar, offerStars, starBonds, starSlots, takeStar, weaponSlots } from "../src/games/lantern-night/constellations";
import { RULES_NOW, rulesFor, stillPlayable } from "../src/games/lantern-night/rules";

/** A keeper whose Kindle (Flare + Embers) and Starfall (Arrows + Comet) pairs are both evolved. */
function ready(gen = STAR_GEN, seed = 7): World {
  const w = newWorld("dusk", "wren", 0, seed, {}, gen);
  w.weapons = { flare: 8, embers: 8, arrows: 8, comet: 8, bell: 3 };
  w.awake = ["flare", "embers", "arrows", "comet"];
  w.charms = { glass: 1 };
  return w;
}

/** Opens a chest the way the night does. */
function open(w: World, big: boolean, boss = false): void {
  K.st = statsOf(w);
  w.ev = [];
  withRng(w, () => openChest(w, big, boss));
}

/** Lets a nearly dead boss fall near the keeper. */
function fell(w: World): void {
  withRng(w, () => {
    spawn(w, "moth", w.x + 300, w.y).hp = 0.5;
  });
  const before = w.bosses;
  for (let i = 0; i < 30 * 5 && w.bosses === before; i++) step(w, 1 / 30, 0, 0);
  expect(w.bosses).toBe(before + 1);
}

describe("Lantern Night constellations", () => {
  it("offers every pair with both weapons evolved when a boss chest opens", () => {
    const w = ready();
    expect(starBonds(w)).toEqual(["kindle", "starfall"]);
    open(w, false);
    expect(w.starOffer ?? []).toEqual([]);
    open(w, true);
    expect(w.starOffer).toEqual(["kindle", "starfall"]);
    expect(bossOwed(w)).toBe(true);
  });

  it("never offers one before rules generation 8, or for a pair that is only awake", () => {
    const old = ready(7);
    open(old, true);
    expect(old.starOffer ?? []).toEqual([]);
    const half = ready();
    half.awake = ["flare", "arrows"];
    open(half, true);
    expect(half.starOffer ?? []).toEqual([]);
  });

  it("fuses the chosen pair: one slot opens and both weapons hit harder", () => {
    const w = ready();
    const before = { flare: weaponNow(w, "flare").dmg, embers: weaponNow(w, "embers").dmg, arrows: weaponNow(w, "arrows").dmg };
    open(w, true);
    takeStar(w, "kindle");
    expect(w.star).toBe("kindle");
    expect(w.starOffer).toEqual([]);
    expect(starSlots(w)).toBe(1);
    expect(inStar(w, "flare") && inStar(w, "embers")).toBe(true);
    expect(inStar(w, "arrows")).toBe(false);
    expect(weaponNow(w, "flare").dmg).toBeCloseTo(before.flare * STAR_DMG);
    expect(weaponNow(w, "embers").dmg).toBeCloseTo(before.embers * STAR_DMG);
    expect(weaponNow(w, "arrows").dmg).toBeCloseTo(before.arrows);
  });

  it("lets a sixth weapon in once the pair shares a slot", () => {
    const w = ready();
    const isNew = (free: number) => offerPool(w.weapons, w.charms, w.awake, w.limit, [], w.gen, free).some((o) => o.t === "weapon" && o.level === 1);
    expect(isNew(starSlots(w))).toBe(false);
    open(w, true);
    takeStar(w, "starfall");
    expect(isNew(starSlots(w))).toBe(true);
    w.weapons.thorns = 1;
    expect(isNew(starSlots(w))).toBe(false);
  });

  it("asks again at the next boss chest after a no, and never after a fusion", () => {
    const w = ready();
    open(w, true);
    takeStar(w, null);
    expect(w.star).toBeUndefined();
    expect(bossOwed(w)).toBe(false);
    open(w, true);
    expect(w.starOffer).toEqual(["kindle", "starfall"]);
    takeStar(w, "kindle");
    open(w, true);
    expect(w.starOffer).toEqual([]);
    expect(w.star).toBe("kindle");
  });

  it("counts the fused pair as one weapon slot", () => {
    const w = ready();
    expect(weaponSlots(w)).toBe(5);
    open(w, true);
    takeStar(w, "kindle");
    expect(weaponSlots(w)).toBe(4);
    w.weapons.thorns = 1;
    expect(weaponSlots(w)).toBe(5);
  });

  it("keeps a pair completed by a second boss chest opened before the answer", () => {
    const w = ready();
    w.awake = ["flare", "embers", "arrows"];
    open(w, true);
    expect(w.starOffer).toEqual(["kindle"]);
    w.awake.push("comet");
    open(w, true);
    expect(w.starOffer).toEqual(["kindle", "starfall"]);
    takeStar(w, "starfall");
    expect(w.star).toBe("starfall");
  });

  it("gives a boss's relic choice with its own chest, after the constellation", () => {
    const w = ready();
    fell(w);
    // The chest still lies where the boss fell: nothing is owed yet.
    expect(w.items.some((it) => it.k === "chest" && it.big && it.boss)).toBe(true);
    expect(w.relicOffer).toEqual([]);
    expect(bossOwed(w)).toBe(false);
    open(w, true, true);
    expect(w.starOffer).toEqual(["kindle", "starfall"]);
    expect(w.relicOffer).toHaveLength(3);
    const at = w.ev.findIndex((e) => e.t === "relic");
    expect(at).toBeGreaterThan(w.ev.findIndex((e) => e.t === "chest"));
    // A second boss chest opened before the pick owes one more choice, and needs no other chest.
    open(w, true, true);
    expect(w.relicDue).toBe(1);
    takeStar(w, null);
    takeRelic(w, w.relicOffer[0]!);
    expect(w.relicOffer).toHaveLength(3);
    expect(w.relicDue).toBe(0);
  });

  it("gives no relic for a big chest no boss dropped, and keeps the old timing before generation 8", () => {
    const w = ready();
    open(w, true);
    expect(w.relicOffer).toEqual([]);
    const old = ready(7);
    fell(old);
    expect(old.relicOffer).toHaveLength(3);
  });

  it("refuses a pair that was not offered or is no longer eligible", () => {
    const w = ready();
    open(w, true);
    takeStar(w, "moths");
    expect(w.star).toBeUndefined();
    offerStars(w);
    w.awake = ["flare", "arrows", "comet"];
    takeStar(w, "kindle");
    expect(w.star).toBeUndefined();
  });

  it("keeps the fusion through a save and reload", () => {
    const w = ready();
    open(w, true);
    takeStar(w, "starfall");
    const back = JSON.parse(JSON.stringify(snapshot(w))) as World;
    expect(back.star).toBe("starfall");
    expect(starSlots(back)).toBe(1);
    expect(weaponNow(back, "comet").dmg).toBeCloseTo(weaponNow(w, "comet").dmg);
  });

  it("switches the Daily by day and the Weekly by week, so no board mixes two rule sets", () => {
    expect(rulesFor("daily", "2026-12-25")).toBe(7);
    expect(rulesFor("daily", "2026-12-26")).toBe(8);
    expect(rulesFor("weekly", "2026-12-27")).toBe(7);
    expect(rulesFor("weekly", "2026-12-28")).toBe(8);
    expect(rulesFor("weekly", "2027-01-03")).toBe(8);
    expect(rulesFor("weekly", "2027-01-04")).toBe(9);
    expect(rulesFor("daily", "2026-12-27")).toBe(8);
    expect(rulesFor("daily", "2026-12-28")).toBe(9);
    expect(rulesFor("dusk", "2026-12-16")).toBe(RULES_NOW);
    expect(rulesFor("shadow", "2026-12-16")).toBe(9);
    const now = new Date("2026-12-29T12:00:00Z");
    expect(stillPlayable({ mode: "weekly", gen: 7 }, "2026-12-29", now)).toBe(false);
    expect(stillPlayable({ mode: "weekly", gen: 8 }, "2026-12-29", now)).toBe(true);
    // A Weekly dealt on 2027-01-04 or later needs the longer pickup reach.
    expect(stillPlayable({ mode: "weekly", gen: 8 }, "2027-01-04", new Date("2027-01-04T12:00:00Z"))).toBe(false);
  });
});
