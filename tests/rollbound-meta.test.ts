import { describe, expect, it } from "vitest";
import { KITS } from "../src/games/rollbound/content";
import { baseRerolls, newRun, potionSlots, shopMark } from "../src/games/rollbound/logic";
import { applyTalents, shardsFor, TALENTS } from "../src/games/rollbound/meta";
import { playRun } from "./rollbound-bot";

describe("rollbound classes", () => {
  it("starts every class with a legal run", () => {
    for (const k of KITS) {
      for (const peril of [0, 4, 8]) {
        const r = newRun(11, k.id, peril);
        expect(r.hp).toBe(r.max);
        expect(r.max).toBeGreaterThan(30);
        expect(r.dice).toHaveLength(5);
        expect(r.potions.length).toBeLessThanOrEqual(potionSlots(r));
      }
    }
  });
  it("gives the Reaver one fewer reroll and the new kits their kit", () => {
    expect(baseRerolls(newRun(1, "reaver", 0))).toBe(baseRerolls(newRun(1, "wanderer", 0)) - 1);
    expect(newRun(1, "reaver", 0).charms).toEqual(["berserk"]);
    expect(newRun(1, "alchemist", 0).potions).toEqual(["flask", "iron", "heal"]);
    expect(newRun(1, "alchemist", 8).potions).toHaveLength(2);
    expect(newRun(1, "cleric", 0).charms).toEqual(["frost"]);
  });
  it("sells exactly the three shard classes", () => {
    expect(KITS.filter((k) => k.cost).map((k) => k.id)).toEqual(["alchemist", "cleric", "reaver"]);
    expect(KITS.filter((k) => k.cost && k.feat)).toEqual([]);
  });
  it("plays the new classes through without breaking", () => {
    for (const kit of ["alchemist", "cleric", "reaver"]) {
      for (let s = 1; s <= 6; s++) {
        const r = playRun(s * 97 + kit.length, 0, kit);
        expect(["won", "dead"]).toContain(r.phase);
      }
    }
  });
});

describe("rollbound talents", () => {
  it("pays more Soul Shards for deeper, harder runs", () => {
    const r = newRun(3, "wanderer", 0);
    expect(shardsFor(r)).toBe(0);
    r.floors = 10;
    r.kills = 8;
    const easy = shardsFor(r);
    expect(easy).toBe(26);
    r.bosses = 1;
    expect(shardsFor(r)).toBe(51);
    r.peril = 4;
    expect(shardsFor(r)).toBeGreaterThan(51);
  });
  it("leaves a run alone with no ranks", () => {
    const plain = newRun(9, "knight", 2);
    const r = newRun(9, "knight", 2);
    applyTalents(r, () => 0);
    expect(r).toEqual(plain);
  });
  it("applies owned ranks to a fresh run", () => {
    const top = (id: string) => TALENTS.find((t) => t.id === id)!.costs.length;
    const plain = newRun(9, "wanderer", 0);
    const r = newRun(9, "wanderer", 0);
    applyTalents(r, top);
    expect(r.max).toBe(plain.max + 25);
    expect(r.hp).toBe(r.max);
    expect(r.crit).toBeCloseTo(plain.crit + 0.1);
    expect(r.gold).toBe(plain.gold + 30);
    expect(r.perks).toEqual({ ward: 3, quick: 2, haggle: 3 });
    expect(r.potions.length).toBe(Math.min(potionSlots(r), plain.potions.length + 2));
    expect(r.charms.length).toBe(plain.charms.length + 1);
    expect(shopMark(r)).toBeCloseTo(shopMark(plain) * 0.85);
  });
});
