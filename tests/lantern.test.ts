import { describe, expect, it } from "vitest";
import { BONDS, LIMIT_MAX, bondPower } from "../src/games/lantern-night/bonds";
import { WEAPONS, offers, stats, weaponFinal } from "../src/games/lantern-night/content";
import { Rand } from "../src/games/core/rng";
import { spawn } from "../src/games/lantern-night/spawn";
import { baseScore, newWorld, statsOf, step, takeRelic, weaponNow, withRng } from "../src/games/lantern-night/sim";

describe("Lantern Night synergies", () => {
  it("puts every weapon in two or three bonds, and each later weapon in exactly two", () => {
    const count = new Map<string, number>();
    for (const b of BONDS) for (const id of [b.a, b.b]) count.set(id, (count.get(id) ?? 0) + 1);
    for (const wp of WEAPONS) {
      const n = count.get(wp.id) ?? 0;
      if (wp.gen) expect(n, wp.id).toBe(2);
      else expect([2, 3], wp.id).toContain(n);
    }
    // A bond never pairs a weapon with itself, and no pair appears twice.
    const pairs = BONDS.map((b) => [b.a, b.b].sort().join("+"));
    expect(new Set(pairs).size).toBe(BONDS.length);
    expect(BONDS.every((b) => b.a !== b.b)).toBe(true);
  });

  it("wakes a bond at level 4 of both weapons, and doubles it when both are evolved", () => {
    expect(bondPower({ flare: 4, embers: 3 }, [], "kindle")).toBe(0);
    expect(bondPower({ flare: 4, embers: 4 }, [], "kindle")).toBe(1);
    expect(bondPower({ flare: 8, embers: 8 }, ["flare", "embers"], "kindle")).toBe(2);
  });

  it("announces a bond once when it wakes in a run", () => {
    const w = newWorld("dusk", "wren", 0, 3);
    w.weapons = { flare: 4, embers: 4 };
    const seen: string[] = [];
    for (let i = 0; i < 90; i++) {
      w.ev = [];
      step(w, 1 / 30, 0, 0);
      for (const e of w.ev) if (e.t === "bond") seen.push(e.id);
    }
    expect(seen).toEqual(["kindle"]);
    expect(w.bonds).toContain("kindle");
  });

  it("offers three new relics when a boss falls", () => {
    const w = newWorld("dusk", "wren", 0, 11);
    w.relics = ["eye"];
    withRng(w, () => {
      const boss = spawn(w, "moth", w.x + 30, w.y);
      boss.hp = 0.5;
    });
    for (let i = 0; i < 30 * 5 && !w.relicOffer.length; i++) step(w, 1 / 30, 0, 0);
    expect(w.relicOffer).toHaveLength(3);
    expect(new Set(w.relicOffer).size).toBe(3);
    expect(w.relicOffer).not.toContain("eye");
  });

  it("applies relic stats", () => {
    const base = stats("wren", {});
    const geared = stats("wren", {}, {}, ["eye", "fang", "shell", "star"]);
    expect(geared.crit).toBeCloseTo(base.crit + 0.12);
    expect(geared.critDmg).toBeCloseTo(base.critDmg + 0.6);
    expect(geared.armor).toBe(base.armor + 3);
    expect(geared.maxHp).toBe(base.maxHp + 40);
    expect(geared.amount).toBe(base.amount + 1);
  });

  it("raises DMG and lowers Cooldown with each Limit Break rank", () => {
    const st = stats("wren", {});
    const plain = weaponFinal("arrows", 8, st, true);
    const broken = weaponFinal("arrows", 8, st, true, LIMIT_MAX);
    expect(broken.dmg).toBeGreaterThan(plain.dmg * 1.9);
    expect(broken.cd).toBeLessThan(plain.cd * 0.8);
  });

  it("offers Limit Break only for evolved weapons", () => {
    const r = new Rand(5);
    const weapons = { arrows: 8, flare: 8, bell: 8, kite: 8, thorns: 8, comet: 8 };
    let limits = 0;
    for (let i = 0; i < 200; i++) {
      for (const o of offers(r, weapons, {}, 1, ["arrows"], {})) {
        if (o.t === "limit") {
          limits++;
          expect(o.id).toBe("arrows");
        }
      }
    }
    expect(limits).toBeGreaterThan(0);
  });

  it("lets Resonance speed up the thorn ring", () => {
    const w = newWorld("dusk", "wren", 0, 9);
    w.weapons = { thorns: 4, bell: 4 };
    const calm = weaponNow(w, "thorns", statsOf(w));
    w.reso = 1;
    const rung = weaponNow(w, "thorns", statsOf(w));
    expect(rung.speed).toBeGreaterThan(calm.speed);
    expect(rung.area).toBeGreaterThan(calm.area);
  });

  it("resumes a save made before synergies existed", () => {
    const old = newWorld("dusk", "wren", 0, 1) as unknown as Record<string, unknown>;
    for (const k of ["limit", "relics", "relicOffer", "bonds", "reso", "lampUsed"]) delete old[k];
    const w = { ...newWorld("dusk", "wren", 0, 1), ...old } as ReturnType<typeof newWorld>;
    for (let i = 0; i < 60; i++) step(w, 1 / 30, 0, 0);
    expect(Number.isFinite(w.hp)).toBe(true);
    expect(w.relics).toEqual([]);
  });
});

describe("Lantern Night review fixes", () => {
  it("keeps Burn ticking while Flare refreshes it faster than a tick", () => {
    const w = newWorld("dusk", "wren", 0, 21);
    const e = withRng(w, () => spawn(w, "warden", w.x + 400, w.y));
    e.hp = e.max = 1e9;
    e.spd = 0;
    let took = 0;
    for (let i = 0; i < 60; i++) {
      e.burn = 3;
      e.bd = 100;
      const before = e.hp;
      step(w, 1 / 30, 0, 0);
      took += before - e.hp;
    }
    expect(took).toBeGreaterThanOrEqual(150);
  });

  it("owes a second relic when two bosses fall before a pick", () => {
    const w = newWorld("dusk", "wren", 0, 13);
    withRng(w, () => {
      spawn(w, "moth", w.x + 30, w.y).hp = 0.5;
      spawn(w, "warden", w.x - 30, w.y).hp = 0.5;
    });
    for (let i = 0; i < 30 * 5 && w.bosses < 2; i++) step(w, 1 / 30, 0, 0);
    expect(w.bosses).toBe(2);
    expect(w.relicDue).toBe(1);
    takeRelic(w, w.relicOffer[0]!);
    expect(w.relics).toHaveLength(1);
    expect(w.relicOffer).toHaveLength(3);
    expect(w.relicOffer).not.toContain(w.relics[0]);
    expect(w.relicDue).toBe(0);
  });

  it("scores Endless time the same for old and new saves", () => {
    const fresh = newWorld("endless", "wren", 0, 4);
    fresh.t = fresh.t0 + 100;
    const legacy = { ...newWorld("endless", "wren", 0, 4), t0: 300, t: 400 };
    expect(baseScore(fresh)).toBe(baseScore(legacy));
  });

  it("gives Turtle Shell its 40 HP at once", () => {
    const w = newWorld("dusk", "wren", 0, 2);
    w.relicOffer = ["shell", "eye", "fang"];
    const hp = w.hp;
    takeRelic(w, "shell");
    expect(w.hp).toBe(hp + 40);
  });
});
