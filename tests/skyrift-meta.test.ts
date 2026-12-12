import { describe, expect, it } from "vitest";
import { isBossSector } from "../src/games/skyrift/content";
import { applyPerk, fluxFor, perkOf, TALENTS } from "../src/games/skyrift/academy";
import { RIFTS, riftDef, riftOffers } from "../src/games/skyrift/rifts";
import { launch, openHangar, rerollCost, routes } from "../src/games/skyrift/hangar";
import { calcStats, newCarry } from "../src/games/skyrift/world";

describe("skyrift rift routes", () => {
  it("offers distinct, seeded routes and none before a boss", () => {
    for (let s = 1; s < 30; s++) {
      const a = riftOffers(7, s, 3);
      expect(riftOffers(7, s, 3)).toEqual(a);
      if (isBossSector(s + 1)) expect(a).toEqual([]);
      else {
        expect(a.length).toBeGreaterThanOrEqual(2);
        expect(new Set(a).size).toBe(a.length);
        for (const id of a) expect(riftDef(id).from).toBeLessThanOrEqual(s + 1);
      }
    }
  });

  it("launch keeps only an offered route", () => {
    const c = newCarry("run", 5, "wisp", 0);
    c.hp = 50;
    const ok = routes(c);
    launch(c, ok[0]!);
    expect(c.rift).toBe(ok[0]);
    const d = newCarry("run", 5, "wisp", 0);
    d.hp = 50;
    const not = RIFTS.find((r) => !routes(d).includes(r.id))!.id;
    launch(d, not);
    expect(d.rift).toBeNull();
  });

  it("route effects reach the stats and the next hangar", () => {
    const c = newCarry("run", 5, "wisp", 0);
    const plain = calcStats(c);
    expect(calcStats({ ...c, rift: "glass" }).dmg).toBeCloseTo(plain.dmg * 1.25);
    expect(calcStats({ ...c, rift: "glass" }).dmgIn).toBe(1.5);
    expect(calcStats({ ...c, rift: "salvage" }).scrapMul).toBeCloseTo(plain.scrapMul * 1.6);
    c.hp = 40;
    c.sector = 2;
    c.rift = "nest";
    expect(openHangar(c, 0).picks).toBe(2);
  });
});

describe("skyrift academy", () => {
  it("clamps stored ranks to each talent's top rank", () => {
    const p = perkOf(() => 99);
    for (const t of TALENTS) expect(p[t.id]).toBe(t.costs.length);
    expect(perkOf(() => 0)).toEqual({});
  });

  it("applies start talents and stat talents", () => {
    const c = newCarry("run", 3, "wisp", 0);
    const base = calcStats(c);
    applyPerk(c, { hull: 2, armor: 1, funds: 3, odstart: 2 });
    expect(c.scrap).toBe(90);
    expect(c.od).toBe(50);
    const st = calcStats(c);
    expect(st.armor).toBe(base.armor + 1);
    expect(st.maxHp).toBeGreaterThan(base.maxHp);
  });

  it("Quartermaster makes the first reroll free", () => {
    const c = newCarry("run", 3, "wisp", 0);
    c.hp = 40;
    const h = openHangar(c, 0);
    expect(rerollCost(c, h)).toBeGreaterThan(0);
    c.perk = { reroll: 1 };
    expect(rerollCost(c, h)).toBe(0);
  });

  it("pays more Flux for deeper, harder runs", () => {
    const c = newCarry("run", 3, "wisp", 0);
    c.run.kills = 200;
    c.run.bosses = 1;
    const low = fluxFor(c, 6);
    expect(low).toBe(6 + 20 + 20);
    expect(fluxFor(c, 10)).toBeGreaterThan(low);
    c.diff = 4;
    expect(fluxFor(c, 6)).toBeGreaterThan(low);
  });
});
